/* =====================================
   MOVIEMIND — SISTEMA DE FAVORITOS
   INTEGRAÇÃO COM NEON E CONTAS
===================================== */

window.MovieMindFavorites = (() => {

    "use strict";


    // =====================================
    // CONFIGURAÇÕES
    // =====================================

    const STORAGE_KEY = "moviemind_favorites";

    const API = {
        AUTH_ME: "/api/auth/me",
        AUTH_CSRF: "/api/auth/csrf",
        FAVORITES: "/api/favorites",
        FAVORITES_SYNC: "/api/favorites/sync"
    };

    const MAX_FAVORITES = 100;
    const INITIAL_EAGER_IMAGES = 4;

    let activeUserId = null;
    let activeUser = null;

    let csrfToken = "";
    let authInitialized = false;

    let syncQueue = Promise.resolve();
    let authRefreshPromise = null;

    let favoritesRevision = 0;
    let lastRenderedSignature = null;


    // =====================================
    // ARMAZENAMENTO LOCAL
    // =====================================

    function getStorageKey() {
        if (activeUserId) {
            return `${STORAGE_KEY}_user_${activeUserId}`;
        }

        return STORAGE_KEY;
    }


    function readStorage(key) {
        try {
            const stored = localStorage.getItem(key);

            if (!stored) {
                return [];
            }

            const parsed = JSON.parse(stored);

            return Array.isArray(parsed)
                ? parsed
                : [];

        } catch (error) {
            console.error(
                "Erro ao carregar favoritos:",
                error
            );

            return [];
        }
    }


    function writeStorage(key, favorites) {
        try {
            localStorage.setItem(
                key,
                JSON.stringify(favorites)
            );

            return true;

        } catch (error) {
            console.error(
                "Erro ao salvar favoritos:",
                error
            );

            return false;
        }
    }


    function removeStorage(key) {
        try {
            localStorage.removeItem(key);

        } catch (error) {
            console.error(
                "Erro ao remover favoritos locais:",
                error
            );
        }
    }


    // =====================================
    // NORMALIZAR FILMES
    // =====================================

    function normalizeMovie(movie) {
        if (!movie || typeof movie !== "object") {
            return null;
        }

        const movieId = Number(movie.id);

        if (
            !Number.isInteger(movieId) ||
            movieId <= 0
        ) {
            return null;
        }

        const voteAverage = Number(movie.vote_average);

        return {
            ...movie,

            id: movieId,

            title: (
                typeof movie.title === "string" &&
                movie.title.trim()
            )
                ? movie.title.trim()
                : "Filme sem título",

            poster_path: (
                typeof movie.poster_path === "string"
            )
                ? movie.poster_path
                : null,

            release_date: (
                typeof movie.release_date === "string"
            )
                ? movie.release_date
                : "",

            vote_average: Number.isFinite(voteAverage)
                ? Math.max(0, Math.min(voteAverage, 10))
                : 0,

            genres: Array.isArray(movie.genres)
                ? movie.genres
                : [],

            keywords: Array.isArray(movie.keywords)
                ? movie.keywords
                : [],

            overview: (
                typeof movie.overview === "string"
            )
                ? movie.overview
                : "",

            overview_language: (
                typeof movie.overview_language === "string"
            )
                ? movie.overview_language
                : "pt-BR"
        };
    }


    // =====================================
    // COMPARAR FAVORITOS
    // =====================================

    function sameFavorite(first, second) {
        const movieA = normalizeMovie(first);
        const movieB = normalizeMovie(second);

        if (!movieA || !movieB) {
            return false;
        }

        return (
            movieA.id === movieB.id &&
            movieA.title === movieB.title &&
            movieA.poster_path === movieB.poster_path &&
            movieA.release_date === movieB.release_date &&
            movieA.vote_average === movieB.vote_average &&
            JSON.stringify(movieA.genres) ===
                JSON.stringify(movieB.genres) &&
            JSON.stringify(movieA.keywords) ===
                JSON.stringify(movieB.keywords) &&
            movieA.overview === movieB.overview &&
            movieA.overview_language === movieB.overview_language
        );
    }


    function sameFavorites(first, second) {
        if (
            !Array.isArray(first) ||
            !Array.isArray(second) ||
            first.length !== second.length
        ) {
            return false;
        }

        return first.every((movie, index) => {
            return sameFavorite(movie, second[index]);
        });
    }


    // =====================================
    // REMOVER DUPLICADOS
    // =====================================

    function mergeFavorites(...lists) {
        const favoritesMap = new Map();

        lists.forEach(list => {
            if (!Array.isArray(list)) {
                return;
            }

            list.forEach(movie => {
                const normalized = normalizeMovie(movie);

                if (!normalized) {
                    return;
                }

                if (!favoritesMap.has(normalized.id)) {
                    favoritesMap.set(
                        normalized.id,
                        normalized
                    );
                }
            });
        });

        return Array.from(
            favoritesMap.values()
        ).slice(0, MAX_FAVORITES);
    }


    // =====================================
    // BUSCAR FAVORITOS
    // =====================================

    function getAll() {
        return readStorage(getStorageKey())
            .map(normalizeMovie)
            .filter(Boolean)
            .slice(0, MAX_FAVORITES);
    }


    // =====================================
    // SALVAR FAVORITOS
    // =====================================

    function saveAll(favorites) {
        const normalized = mergeFavorites(favorites);
        const key = getStorageKey();

        if (!activeUserId && normalized.length === 0) {
            removeStorage(key);

        } else {
            writeStorage(key, normalized);
        }

        return normalized;
    }


    // =====================================
    // VERIFICAR SE É FAVORITO
    // =====================================

    function has(movieId) {
        return getAll().some(
            movie => String(movie.id) === String(movieId)
        );
    }


    // =====================================
    // NOTIFICAR ALTERAÇÕES
    // =====================================

    function notifyChanges() {
        window.dispatchEvent(
            new CustomEvent("moviemind:favorites-changed", {
                detail: {
                    favorites: getAll(),
                    userId: activeUserId
                }
            })
        );
    }


    // =====================================
    // COMUNICAR ESTADO DA CONTA
    // =====================================

    function notifyAccountState(user = activeUser) {
        window.dispatchEvent(
            new CustomEvent("moviemind:account-state", {
                detail: {
                    user: user ? {
                        id: user.id,
                        email: user.email,
                        display_name: user.display_name
                    } : null,

                    csrfToken
                }
            })
        );
    }


    // =====================================
    // TOKEN DE SEGURANÇA
    // =====================================

    async function getCsrfToken() {
        if (csrfToken) {
            return csrfToken;
        }

        try {
            const response = await fetch(API.AUTH_CSRF, {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            });

            if (!response.ok) {
                return "";
            }

            const data = await response.json();

            csrfToken = data.csrf_token || "";

            return csrfToken;

        } catch (error) {
            console.error(
                "Erro ao recuperar token de segurança:",
                error
            );

            return "";
        }
    }


    // =====================================
    // SINCRONIZAÇÃO COM O SERVIDOR
    // =====================================

    async function syncFavoritesWithServer() {
        if (!activeUserId) {
            return false;
        }

        const userId = activeUserId;

        const token = await getCsrfToken();

        if (
            !token ||
            activeUserId !== userId
        ) {
            return false;
        }

        const favorites = getAll();
        const revisionAtStart = favoritesRevision;

        try {
            const response = await fetch(API.FAVORITES_SYNC, {
                method: "POST",

                credentials: "same-origin",

                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": token
                },

                body: JSON.stringify({
                    favorites
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                console.warn(
                    "Falha na sincronização de favoritos:",
                    data.message || response.status
                );

                return false;
            }

            if (activeUserId !== userId) {
                return false;
            }

            // Alterações feitas durante o envio serão
            // transmitidas pela próxima operação da fila.
            if (favoritesRevision !== revisionAtStart) {
                return true;
            }

            return true;

        } catch (error) {
            console.error(
                "Erro ao sincronizar favoritos com o servidor:",
                error
            );

            return false;
        }
    }


    function scheduleServerSync() {
        if (!activeUserId || !authInitialized) {
            return Promise.resolve(false);
        }

        // Mantém as operações em sequência.
        syncQueue = syncQueue
            .catch(() => false)
            .then(() => syncFavoritesWithServer());

        return syncQueue;
    }


    // =====================================
    // CARREGAR FAVORITOS DA CONTA
    // =====================================

    async function loadAccountFavorites() {
        if (!activeUserId) {
            return false;
        }

        const userId = activeUserId;
        const accountKey = getStorageKey();

        try {
            const response = await fetch(API.FAVORITES, {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            });

            if (!response.ok) {
                throw new Error(
                    `Falha ao buscar favoritos: ${response.status}`
                );
            }

            const data = await response.json();

            if (!data.success) {
                throw new Error(
                    data.message ||
                    "Não foi possível carregar os favoritos."
                );
            }

            if (activeUserId !== userId) {
                return false;
            }

            const serverFavorites = Array.isArray(data.favorites)
                ? data.favorites
                : [];

            // Recupera os dados locais atualizados.
            const localAccountFavorites = readStorage(accountKey);
            const guestFavorites = readStorage(STORAGE_KEY);

            // Prioridade:
            // 1. Dados da conta no servidor.
            // 2. Dados locais da conta.
            // 3. Favoritos anteriores do visitante.
            const mergedFavorites = mergeFavorites(
                serverFavorites,
                localAccountFavorites,
                guestFavorites
            );

            if (activeUserId !== userId) {
                return false;
            }

            saveAll(mergedFavorites);

            // Evita POST quando a lista já está atualizada.
            let synced = true;

            if (!sameFavorites(mergedFavorites, serverFavorites)) {
                synced = await scheduleServerSync();
            }

            if (
                synced &&
                activeUserId === userId
            ) {
                removeStorage(STORAGE_KEY);
            }

            notifyChanges();

            return synced;

        } catch (error) {
            console.error(
                "Erro ao carregar favoritos da conta:",
                error
            );

            // Mantém a coleção local disponível mesmo
            // quando o servidor estiver temporariamente indisponível.
            if (activeUserId === userId) {
                const localAccountFavorites = readStorage(accountKey);
                const guestFavorites = readStorage(STORAGE_KEY);

                const fallbackFavorites = mergeFavorites(
                    localAccountFavorites,
                    guestFavorites
                );

                saveAll(fallbackFavorites);

                notifyChanges();
            }

            return false;
        }
    }


    // =====================================
    // VERIFICAR SESSÃO DO USUÁRIO
    // =====================================

    function refreshAccount() {
        // Impede consultas simultâneas de autenticação.
        if (authRefreshPromise) {
            return authRefreshPromise;
        }

        authRefreshPromise = (async () => {
            try {
                const response = await fetch(API.AUTH_ME, {
                    method: "GET",
                    credentials: "same-origin",
                    cache: "no-store"
                });

                if (!response.ok) {
                    throw new Error(
                        "Não foi possível verificar a sessão."
                    );
                }

                const data = await response.json();

                csrfToken = data.csrf_token || "";

                if (
                    !data.authenticated ||
                    !data.user ||
                    !Number.isInteger(Number(data.user.id))
                ) {
                    activeUserId = null;
                    activeUser = null;
                    authInitialized = true;

                    notifyAccountState(null);
                    notifyChanges();

                    return false;
                }

                const userId = Number(data.user.id);

                if (userId <= 0) {
                    activeUserId = null;
                    activeUser = null;
                    authInitialized = true;

                    notifyAccountState(null);
                    notifyChanges();

                    return false;
                }

                activeUserId = userId;

                activeUser = {
                    id: userId,
                    email: data.user.email || "",
                    display_name: data.user.display_name || ""
                };

                authInitialized = true;

                // Informa o cabeçalho sem uma segunda consulta.
                notifyAccountState(activeUser);

                // Exibe imediatamente os favoritos disponíveis
                // na cópia local da conta.
                notifyChanges();

                // Atualiza os dados do Neon em seguida.
                await loadAccountFavorites();

                return true;

            } catch (error) {
                console.error(
                    "Erro ao verificar autenticação:",
                    error
                );

                authInitialized = true;

                // Não apaga uma sessão conhecida por causa
                // de uma falha temporária de conexão.
                notifyAccountState(activeUser);

                return false;

            } finally {
                authRefreshPromise = null;
            }
        })();

        return authRefreshPromise;
    }


    // =====================================
    // ADICIONAR OU REMOVER FAVORITO
    // =====================================

    function toggle(movie) {
        const normalizedMovie = normalizeMovie(movie);

        if (!normalizedMovie) {
            console.error(
                "Filme inválido para favoritos."
            );

            return false;
        }

        let favorites = getAll();

        const alreadyFavorite = favorites.some(
            item => item.id === normalizedMovie.id
        );

        if (alreadyFavorite) {
            favorites = favorites.filter(
                item => item.id !== normalizedMovie.id
            );

        } else {
            if (favorites.length >= MAX_FAVORITES) {
                console.warn(
                    `Limite de ${MAX_FAVORITES} favoritos atingido.`
                );

                return false;
            }

            favorites.push(normalizedMovie);
        }

        favoritesRevision++;

        saveAll(favorites);

        notifyChanges();

        scheduleServerSync();

        return !alreadyFavorite;
    }


    // =====================================
    // REMOVER FAVORITO
    // =====================================

    function remove(movieId) {
        const favorites = getAll().filter(
            movie => String(movie.id) !== String(movieId)
        );

        favoritesRevision++;

        saveAll(favorites);

        notifyChanges();

        scheduleServerSync();
    }


    // =====================================
    // LIMPAR TODOS OS FAVORITOS
    // =====================================

    function clear() {
        favoritesRevision++;

        saveAll([]);

        notifyChanges();

        scheduleServerSync();
    }


    // =====================================
    // ATUALIZAR BOTÕES
    // =====================================

    function updateButtons(root = document) {
        root.querySelectorAll("[data-favorite-id]").forEach(button => {
            const favorite = has(button.dataset.favoriteId);

            button.classList.toggle(
                "is-favorite",
                favorite
            );

            button.setAttribute(
                "aria-pressed",
                String(favorite)
            );

            button.setAttribute(
                "aria-label",
                favorite
                    ? "Remover dos favoritos"
                    : "Adicionar aos favoritos"
            );

            const icon = button.querySelector("i, svg");

            if (icon) {
                icon.classList.toggle(
                    "filled",
                    favorite
                );
            }
        });
    }


    // =====================================
    // ELEMENTOS DA PÁGINA DE FAVORITOS
    // =====================================

    function renderPage() {
        const grid = document.getElementById("favorites-grid");
        const emptyState = document.getElementById("empty-favorites");
        const counter = document.getElementById("favorites-count");
        const clearButton = document.getElementById("clear-favorites");

        if (!grid) {
            return;
        }

        const favorites = getAll();

        // Atualiza o contador.
        if (counter) {
            counter.textContent =
                `${favorites.length} ${
                    favorites.length === 1
                        ? "filme salvo"
                        : "filmes salvos"
                }`;
        }

        // Atualiza o botão de limpar.
        if (clearButton) {
            clearButton.hidden = favorites.length === 0;
        }

        // Atualiza o estado vazio.
        if (emptyState) {
            emptyState.hidden = favorites.length > 0;
        }

        // Evita reconstruir os cards quando nada mudou.
        const signature = JSON.stringify(favorites);

        if (
            signature === lastRenderedSignature &&
            grid.dataset.rendered === "true"
        ) {
            return;
        }

        grid.replaceChildren();

        if (favorites.length === 0) {
            lastRenderedSignature = signature;
            grid.dataset.rendered = "true";
            return;
        }

        const fragment = document.createDocumentFragment();

        favorites.forEach((movie, index) => {
            const card = document.createElement("article");

            card.className = "movie-card";
            card.dataset.movieId = movie.id;


            // =====================================
            // PÔSTER
            // =====================================

            const posterContainer = document.createElement("div");

            posterContainer.className = "movie-poster-container";

            if (movie.poster_path) {
                const poster = document.createElement("img");

                poster.className = "movie-poster";
                poster.alt = `Pôster de ${movie.title || "filme"}`;

                // Prioriza os primeiros pôsteres.
                poster.loading = index < INITIAL_EAGER_IMAGES
                    ? "eager"
                    : "lazy";

                poster.decoding = "async";

                if ("fetchPriority" in poster) {
                    poster.fetchPriority = index < 2
                        ? "high"
                        : "low";
                }

                poster.src =
                    `https://image.tmdb.org/t/p/w500${movie.poster_path}`;

                poster.addEventListener("error", () => {
                    poster.remove();

                    const placeholder = document.createElement("span");

                    placeholder.textContent = "Imagem indisponível";

                    posterContainer.classList.add("no-poster");
                    posterContainer.appendChild(placeholder);

                }, { once: true });

                posterContainer.appendChild(poster);

            } else {
                posterContainer.classList.add("no-poster");

                const placeholder = document.createElement("span");

                placeholder.textContent = "Pôster indisponível";

                posterContainer.appendChild(placeholder);
            }


            // =====================================
            // INFORMAÇÕES
            // =====================================

            const info = document.createElement("div");

            info.className = "movie-info";

            const title = document.createElement("h3");

            title.textContent = movie.title || "Filme sem título";

            const year = document.createElement("span");

            year.className = "movie-year";

            year.textContent = movie.release_date
                ? movie.release_date.substring(0, 4)
                : "Ano não informado";

            const rating = document.createElement("span");

            rating.className = "movie-rating";

            rating.textContent =
                `★ ${Number(movie.vote_average || 0).toFixed(1)}`;


            // =====================================
            // BOTÃO REMOVER
            // =====================================

            const removeButton = document.createElement("button");

            removeButton.className = "favorite-remove-btn";
            removeButton.type = "button";
            removeButton.textContent = "♥ Remover dos favoritos";

            removeButton.setAttribute(
                "aria-label",
                `Remover ${movie.title || "filme"} dos favoritos`
            );

            removeButton.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();

                remove(movie.id);
            });


            // =====================================
            // MONTAR CARD
            // =====================================

            info.append(
                title,
                year,
                rating,
                removeButton
            );

            card.append(
                posterContainer,
                info
            );

            fragment.appendChild(card);
        });

        grid.appendChild(fragment);

        lastRenderedSignature = signature;
        grid.dataset.rendered = "true";
    }


    // =====================================
    // EVENTO DO BOTÃO LIMPAR
    // =====================================

    function setupClearButton() {
        const clearButton = document.getElementById("clear-favorites");

        if (
            !clearButton ||
            clearButton.dataset.listenerAdded === "true"
        ) {
            return;
        }

        clearButton.dataset.listenerAdded = "true";

        clearButton.addEventListener("click", () => {
            if (getAll().length === 0) {
                return;
            }

            const confirmed = confirm(
                "Tem certeza de que deseja remover todos os filmes dos favoritos?"
            );

            if (confirmed) {
                clear();
            }
        });
    }


    // =====================================
    // SINCRONIZAÇÃO ENTRE ABAS
    // =====================================

    window.addEventListener("storage", event => {
        const accountPrefix = `${STORAGE_KEY}_user_`;

        const isFavoritesStorage =
            event.key === STORAGE_KEY ||
            (
                typeof event.key === "string" &&
                event.key.startsWith(accountPrefix)
            );

        if (!isFavoritesStorage) {
            return;
        }

        notifyChanges();
    });


    // =====================================
    // EVENTOS INTERNOS
    // =====================================

    window.addEventListener(
        "moviemind:favorites-changed",
        () => {
            updateButtons();
            renderPage();
        }
    );


    // Atualiza a conta após login ou logout.
    window.addEventListener(
        "moviemind:auth-changed",
        () => {
            refreshAccount();
        }
    );


    // =====================================
    // INICIALIZAÇÃO
    // =====================================

    function init() {
        updateButtons();
        renderPage();

        setupClearButton();

        // Uma única verificação de autenticação.
        refreshAccount();
    }


    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );

    } else {
        init();
    }


    // =====================================
    // API PÚBLICA
    // =====================================

    return {
        getAll,
        has,
        toggle,
        remove,
        clear,
        updateButtons,
        renderPage,

        refreshAccount,
        syncWithAccount: scheduleServerSync,

        isAuthenticated: () => Boolean(activeUserId),

        getUserId: () => activeUserId
    };

})();