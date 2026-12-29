
/* =====================================
   MOVIEMIND — SISTEMA DE FAVORITOS
   INTEGRAÇÃO COM NEON E CONTAS
   VERSÃO OTIMIZADA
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
        return activeUserId
            ? `${STORAGE_KEY}_user_${activeUserId}`
            : STORAGE_KEY;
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
        if (!activeUserId || !authInitialized) {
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

            // Se houve alterações durante o envio,
            // a próxima operação da fila enviará a versão atual.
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

        syncQueue = syncQueue
            .catch(() => false)
            .then(() => syncFavoritesWithServer());

        return syncQueue;
    }


    // =====================================
    // PROCESSAR FAVORITOS RECEBIDOS
    // DIRETAMENTE DE /api/auth/me
    // =====================================

    async function loadAccountFavorites(serverFavorites = []) {
        if (!activeUserId) {
            return false;
        }

        const userId = activeUserId;
        const accountKey = getStorageKey();

        const revisionAtStart = favoritesRevision;

        try {
            const receivedFavorites = Array.isArray(serverFavorites)
                ? serverFavorites
                : [];

            // Recupera os dados locais.
            const localAccountFavorites = readStorage(accountKey);
            const guestFavorites = readStorage(STORAGE_KEY);

            // Prioridade:
            // 1. Favoritos da conta no Neon.
            // 2. Favoritos locais da conta.
            // 3. Favoritos anteriores do visitante.
            const mergedFavorites = mergeFavorites(
                receivedFavorites,
                localAccountFavorites,
                guestFavorites
            );

            if (activeUserId !== userId) {
                return false;
            }

            saveAll(mergedFavorites);

            notifyChanges();

            // Evita sincronizar quando o servidor já
            // possui exatamente os mesmos favoritos.
            const needsSync = !sameFavorites(
                mergedFavorites,
                receivedFavorites
            );

            if (!needsSync) {
                if (
                    activeUserId === userId &&
                    favoritesRevision === revisionAtStart
                ) {
                    removeStorage(STORAGE_KEY);
                }

                return true;
            }

            const synced = await scheduleServerSync();

            // Só remove a cópia de visitante depois de
            // sincronizar e se não houve alteração durante o processo.
            if (
                synced &&
                activeUserId === userId &&
                favoritesRevision === revisionAtStart
            ) {
                removeStorage(STORAGE_KEY);
            }

            return synced;

        } catch (error) {
            console.error(
                "Erro ao processar favoritos da conta:",
                error
            );

            return false;
        }
    }


    // =====================================
    // VERIFICAR SESSÃO DO USUÁRIO
    // =====================================

    function refreshAccount() {
        // Impede consultas simultâneas.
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

                // Atualiza o cabeçalho sem outra consulta.
                notifyAccountState(activeUser);

                // Exibe imediatamente a cópia local.
                notifyChanges();

                // Os favoritos do Neon já vieram na resposta
                // de /api/auth/me. Não fazemos outro GET.
                await loadAccountFavorites(data.favorites);

                return true;

            } catch (error) {
                console.error(
                    "Erro ao verificar autenticação:",
                    error
                );

                authInitialized = true;

                // Preserva o estado conhecido em falhas temporárias.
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

        if (counter) {
            counter.textContent =
                `${favorites.length} ${
                    favorites.length === 1
                        ? "filme salvo"
                        : "filmes salvos"
                }`;
        }

        if (clearButton) {
            clearButton.hidden = favorites.length === 0;
        }

        if (emptyState) {
            emptyState.hidden = favorites.length > 0;
        }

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