
/* ==========================================
   MOVIEMIND — DETALHES DOS FILMES EM TODAS AS PÁGINAS
========================================== */

(() => {
    "use strict";

    const MOVIE_DETAILS_URL = "/api/movie/";
    let activeModal = null;
    let modalRequestId = 0;

    /* ==========================================
       CORAÇÃO 3D VERMELHO
    ========================================== */

    const FAVORITE_HEART_SVG = `
        <svg
            viewBox="0 0 64 64"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            focusable="false"
        >
            <defs>
                <linearGradient
                    id="favoriteHeartGradient"
                    x1="0"
                    y1="0"
                    x2="0.8"
                    y2="1"
                >
                    <stop offset="0%" stop-color="#FF8A91"/>
                    <stop offset="35%" stop-color="#FF354F"/>
                    <stop offset="70%" stop-color="#F01438"/>
                    <stop offset="100%" stop-color="#B80D2C"/>
                </linearGradient>

                <linearGradient
                    id="favoriteHeartHighlight"
                    x1="0"
                    y1="0"
                    x2="1"
                    y2="1"
                >
                    <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
                    <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
                </linearGradient>

                <filter
                    id="favoriteHeartShadow"
                    x="-40%"
                    y="-40%"
                    width="180%"
                    height="190%"
                >
                    <feGaussianBlur stdDeviation="2.5"/>
                </filter>
            </defs>

            <ellipse
                cx="32"
                cy="57"
                rx="17"
                ry="3"
                fill="#000000"
                opacity="0.22"
                filter="url(#favoriteHeartShadow)"
            />

            <path
                d="
                    M32 55
                    C25 49 7 36 6 22
                    C5 11 13 5 23 6
                    C28 6 31 10 32 15
                    C35 8 41 5 48 7
                    C58 10 61 20 56 31
                    C51 42 39 51 32 55
                    Z
                "
                fill="url(#favoriteHeartGradient)"
                stroke="#D91035"
                stroke-width="1"
            />

            <path
                d="
                    M12 20
                    C13 11 20 9 25 12
                    C28 14 28 17 27 20
                    C25 18 21 17 18 20
                    C15 22 15 27 14 29
                    C12 26 11 23 12 20
                    Z
                "
                fill="url(#favoriteHeartHighlight)"
                opacity="0.95"
            />

            <path
                d="M18 34 C21 43 28 48 33 51"
                fill="none"
                stroke="#FFFFFF"
                stroke-width="2"
                stroke-linecap="round"
                opacity="0.24"
            />
        </svg>
    `;


    /* ==========================================
       ELEMENTOS
    ========================================== */

    function createElement(tag, className = "", text = "") {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== "") {
            element.textContent = text;
        }

        return element;
    }


    /* ==========================================
       SISTEMA DE FAVORITOS
    ========================================== */

    function readStoredFavorites() {
        try {
            const stored = localStorage.getItem("moviemind_favorites");
            const parsed = stored ? JSON.parse(stored) : [];

            return Array.isArray(parsed) ? parsed : [];

        } catch (error) {
            console.warn(
                "Não foi possível ler os favoritos salvos.",
                error
            );

            return [];
        }
    }

    function getFavorites() {
        try {
            if (
                window.MovieMindFavorites &&
                typeof window.MovieMindFavorites.getAll === "function"
            ) {
                const favorites = window.MovieMindFavorites.getAll();

                if (Array.isArray(favorites)) {
                    return favorites;
                }
            }

        } catch (error) {
            console.warn(
                "O módulo de favoritos não pôde ser consultado.",
                error
            );
        }

        return readStoredFavorites();
    }

    function isMovieFavorite(movieId) {
        return getFavorites().some(
            favorite => Number(favorite.id) === Number(movieId)
        );
    }

    function createFavoriteData(movie) {
    return {
        id: Number(movie.id),
        title: movie.title || "Filme sem título",
        poster_path: movie.poster_path || null,
        release_date: movie.release_date || "",
        vote_average: Number(movie.vote_average) || 0,
        genres: Array.isArray(movie.genres) ? movie.genres : [],
        keywords: Array.isArray(movie.keywords) ? movie.keywords : [],
        overview: movie.overview || "",
        overview_language: movie.overview_language || "pt-BR"
        };
    }

    function toggleMovieFavorite(movie) {
        const favoriteData = createFavoriteData(movie);

        try {
            if (
                window.MovieMindFavorites &&
                typeof window.MovieMindFavorites.toggle === "function"
            ) {
                window.MovieMindFavorites.toggle(favoriteData);

                return isMovieFavorite(favoriteData.id);
            }

            const favorites = readStoredFavorites();

            const alreadyFavorite = favorites.some(
                favorite => Number(favorite.id) === favoriteData.id
            );

            const updatedFavorites = alreadyFavorite
                ? favorites.filter(
                    favorite => Number(favorite.id) !== favoriteData.id
                )
                : [...favorites, favoriteData];

            localStorage.setItem(
                "moviemind_favorites",
                JSON.stringify(updatedFavorites)
            );

            window.dispatchEvent(
                new CustomEvent("moviemind:favorites-changed", {
                    detail: { favorites: updatedFavorites }
                })
            );

            return !alreadyFavorite;

        } catch (error) {
            console.error(
                "Não foi possível atualizar os favoritos.",
                error
            );

            return isMovieFavorite(favoriteData.id);
        }
    }


    /* ==========================================
       FORMATAÇÃO
    ========================================== */

    function formatDate(dateString) {
        if (!dateString) return "Data não informada";

        const parts = dateString.split("-");

        if (parts.length !== 3) return dateString;

        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    function formatRuntime(runtime) {
        if (!Number.isFinite(runtime) || runtime <= 0) {
            return "Duração não informada";
        }

        const hours = Math.floor(runtime / 60);
        const minutes = runtime % 60;

        if (hours === 0) return `${minutes} min`;
        if (minutes === 0) return `${hours}h`;

        return `${hours}h ${minutes}min`;
    }

    function formatNumber(value) {
        const number = Number(value);

        return Number.isFinite(number)
            ? number.toLocaleString("pt-BR")
            : "0";
    }

    function createImage(url, alt, className) {
        const image = createElement("img", className);

        image.src = url;
        image.alt = alt || "";
        image.loading = "lazy";

        image.addEventListener(
            "error",
            () => image.remove(),
            { once: true }
        );

        return image;
    }


    /* ==========================================
       FECHAR JANELA
    ========================================== */

    function closeMovieModal() {
        modalRequestId++;

        if (!activeModal) return;

        activeModal.remove();
        activeModal = null;

        document.body.classList.remove("movie-modal-open");

        document.removeEventListener(
            "keydown",
            handleModalKeyboard
        );
    }

    function handleModalKeyboard(event) {
        if (event.key === "Escape") {
            closeMovieModal();
        }
    }


    /* ==========================================
       SEÇÕES DO MODAL
    ========================================== */

    function createModalSection(title, className = "") {
        const sectionElement = createElement(
            "section",
            `movie-modal-section ${className}`.trim()
        );

        sectionElement.appendChild(
            createElement(
                "h3",
                "movie-modal-section-title",
                title
            )
        );

        return sectionElement;
    }


    /* ==========================================
       ATUALIZAR CORAÇÃO
    ========================================== */

    function updateFavoriteButton(button, isFavorite) {
        button.classList.toggle("is-favorite", isFavorite);

        button.setAttribute(
            "aria-pressed",
            String(isFavorite)
        );

        button.setAttribute(
            "aria-label",
            isFavorite
                ? "Remover dos favoritos"
                : "Adicionar aos favoritos"
        );

        const icon = button.querySelector(
            ".movie-modal-favorite-icon"
        );

        if (icon) {
            icon.innerHTML = isFavorite
                ? FAVORITE_HEART_SVG
                : "♡";

            icon.classList.toggle(
                "is-filled",
                isFavorite
            );
        }
    }

    function createFavoriteButton(movie) {
        const button = createElement(
            "button",
            "movie-modal-favorite"
        );

        button.type = "button";

        const icon = createElement(
            "span",
            "movie-modal-favorite-icon",
            "♡"
        );

        icon.setAttribute("aria-hidden", "true");

        button.appendChild(icon);

        updateFavoriteButton(
            button,
            isMovieFavorite(movie.id)
        );

        button.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();

            updateFavoriteButton(
                button,
                toggleMovieFavorite(movie)
            );
        });

        return button;
    }


    /* ==========================================
       ONDE ASSISTIR
    ========================================== */

    function createProviderGroup(title, providers) {
        const group = createElement(
            "div",
            "movie-provider-group"
        );

        group.appendChild(
            createElement(
                "h4",
                "movie-provider-heading",
                title
            )
        );

        if (
            !Array.isArray(providers) ||
            providers.length === 0
        ) {
            group.appendChild(
                createElement(
                    "p",
                    "movie-provider-empty",
                    "Nenhuma opção informada."
                )
            );

            return group;
        }

        const list = createElement(
            "div",
            "movie-provider-list"
        );

        providers.forEach(provider => {
            const providerName = provider.name || "Plataforma";

            const normalizedName = providerName.toLocaleLowerCase("pt-BR");

            const isHboAmazon = normalizedName.includes(
                "hbo max amazon channel"
            );

            const item = createElement(
                "div",
                `movie-provider-item${isHboAmazon ? " movie-provider-item--wide-logo" : ""}`
            );

            if (provider.logo) {
                item.appendChild(
                    createImage(
                        provider.logo,
                        `Logo ${providerName}`,
                        "movie-provider-logo"
                    )
                );
            }

            const name = createElement(
                "span",
                "movie-provider-name",
                providerName
            );

            name.title = providerName;

            item.appendChild(name);
            list.appendChild(item);
        });

        group.appendChild(list);

        return group;
    }


    /* ==========================================
       RENDERIZAR DETALHES DO FILME
    ========================================== */

    function renderMovieDetails(modal, movie) {
        const body = modal.querySelector(".movie-modal-body");

        if (!body) return;

        body.innerHTML = "";


        /* CAPA */

        const hero = createElement(
            "div",
            "movie-modal-hero"
        );

        /*
           A imagem é aplicada sem gradiente inline.
           O escurecimento fica exclusivamente no
           ::after do movie-details.css, cobrindo
           toda a área do banner.
        */

        if (movie.backdrop_path) {
            hero.style.backgroundImage =
                `url("https://image.tmdb.org/t/p/w1280${movie.backdrop_path}")`;
        }

        const heroContent = createElement(
            "div",
            "movie-modal-hero-content"
        );

        const title = createElement(
            "h2",
            "movie-modal-title",
            movie.title || "Filme sem título"
        );

        const originalTitle =
            movie.original_title &&
            movie.original_title !== movie.title
                ? createElement(
                    "p",
                    "movie-modal-original-title",
                    movie.original_title
                )
                : null;

        const metadata = createElement(
            "div",
            "movie-modal-metadata"
        );

        const year = movie.release_date
            ? movie.release_date.substring(0, 4)
            : "Ano desconhecido";

        metadata.append(
            createElement("span", "", year),
            createElement(
                "span",
                "",
                formatRuntime(movie.runtime)
            )
        );

        const rating = Number(movie.vote_average);

        if (rating > 0) {
            metadata.appendChild(
                createElement(
                    "span",
                    "movie-modal-rating",
                    `★ ${rating.toFixed(1)} / 10`
                )
            );
        }

        heroContent.appendChild(title);

        if (originalTitle) {
            heroContent.appendChild(originalTitle);
        }

        heroContent.appendChild(metadata);

        hero.append(
            heroContent,
            createFavoriteButton(movie)
        );

        body.appendChild(hero);


        /* PÔSTER E INFORMAÇÕES */

        const detailsGrid = createElement(
            "div",
            "movie-modal-details-grid"
        );

        const posterColumn = createElement(
            "div",
            "movie-modal-poster-column"
        );

        if (movie.poster_path) {
            posterColumn.appendChild(
                createImage(
                    `https://image.tmdb.org/t/p/w500${movie.poster_path}`,
                    `Pôster de ${movie.title || "filme"}`,
                    "movie-modal-poster"
                )
            );
        }

        detailsGrid.appendChild(posterColumn);

        const information = createElement(
            "div",
            "movie-modal-information"
        );


        /* SINOPSE */

        const synopsis = createModalSection("Sinopse");

        synopsis.appendChild(
            createElement(
                "p",
                "movie-modal-overview",
                movie.overview ||
                    "Sinopse não disponível em português."
            )
        );

        information.appendChild(synopsis);


        /* GÊNEROS */

        const genres = createModalSection("Gêneros");

        if (
            Array.isArray(movie.genres) &&
            movie.genres.length > 0
        ) {
            const genreList = createElement(
                "div",
                "movie-modal-tags"
            );

            movie.genres.forEach(genre => {
                genreList.appendChild(
                    createElement(
                        "span",
                        "movie-modal-tag",
                        genre
                    )
                );
            });

            genres.appendChild(genreList);

        } else {
            genres.appendChild(
                createElement(
                    "p",
                    "movie-modal-muted",
                    "Gêneros não informados."
                )
            );
        }

        information.appendChild(genres);


        /* DIREÇÃO */

        const directorSection = createModalSection("Direção");

        if (
            Array.isArray(movie.directors) &&
            movie.directors.length > 0
        ) {
            directorSection.appendChild(
                createElement(
                    "p",
                    "movie-modal-detail-line",
                    movie.directors.join(", ")
                )
            );

        } else {
            directorSection.appendChild(
                createElement(
                    "p",
                    "movie-modal-muted",
                    "Informação de direção não disponível."
                )
            );
        }

        information.appendChild(directorSection);


        /* INFORMAÇÕES */

        const extra = createModalSection("Informações");

        extra.append(
            createElement(
                "p",
                "movie-modal-detail-line",
                `Lançamento: ${formatDate(movie.release_date)}`
            ),

            createElement(
                "p",
                "movie-modal-detail-line",
                `Duração: ${formatRuntime(movie.runtime)}`
            ),

            createElement(
                "p",
                "movie-modal-detail-line",
                `Avaliações: ${formatNumber(movie.vote_count)}`
            )
        );

        information.appendChild(extra);

        detailsGrid.appendChild(information);

        body.appendChild(detailsGrid);


        /* ELENCO */

        const castSection = createModalSection(
            "Elenco principal"
        );

        if (
            Array.isArray(movie.cast) &&
            movie.cast.length > 0
        ) {
            const castList = createElement(
                "div",
                "movie-cast-list"
            );

            movie.cast.forEach(person => {
                const item = createElement(
                    "div",
                    "movie-cast-item"
                );

                if (person.photo) {
                    item.appendChild(
                        createImage(
                            person.photo,
                            person.name,
                            "movie-cast-photo"
                        )
                    );

                } else {
                    item.appendChild(
                        createElement(
                            "div",
                            "movie-cast-photo-placeholder",
                            "?"
                        )
                    );
                }

                const text = createElement(
                    "div",
                    "movie-cast-text"
                );

                text.appendChild(
                    createElement(
                        "strong",
                        "",
                        person.name || "Nome não informado"
                    )
                );

                if (person.character) {
                    text.appendChild(
                        createElement(
                            "span",
                            "",
                            person.character
                        )
                    );
                }

                item.appendChild(text);
                castList.appendChild(item);
            });

            castSection.appendChild(castList);

        } else {
            castSection.appendChild(
                createElement(
                    "p",
                    "movie-modal-muted",
                    "Informações de elenco não disponíveis."
                )
            );
        }

        body.appendChild(castSection);


        /* ONDE ASSISTIR */

        const providers = movie.watch_providers || {};

        const watchSection = createModalSection(
            "Onde assistir no Brasil",
            "movie-watch-section"
        );

        watchSection.appendChild(
            createElement(
                "p",
                "movie-modal-muted",
                "A disponibilidade pode mudar conforme o catálogo de cada plataforma."
            )
        );

        watchSection.append(
            createProviderGroup(
                "Streaming",
                providers.streaming
            ),

            createProviderGroup(
                "Aluguel",
                providers.rent
            ),

            createProviderGroup(
                "Compra",
                providers.buy
            )
        );

        const hasProviders = [
            providers.streaming,
            providers.rent,
            providers.buy
        ].some(
            list => Array.isArray(list) && list.length > 0
        );

        if (!hasProviders) {
            watchSection.appendChild(
                createElement(
                    "p",
                    "movie-provider-unavailable",
                    "O TMDB não informa opções de streaming, aluguel ou compra para este filme no Brasil."
                )
            );
        }

        if (providers.link) {
            const link = createElement(
                "a",
                "movie-watch-link",
                "Consultar disponibilidade no TMDB ↗"
            );

            link.href = providers.link;
            link.target = "_blank";
            link.rel = "noopener noreferrer";

            watchSection.appendChild(link);
        }

        body.appendChild(watchSection);


        /* FINALIZAR CARREGAMENTO */

        modal.querySelector(
            ".movie-modal-loading"
        )?.remove();

        body.hidden = false;
    }


    /* ==========================================
       ABRIR DETALHES
    ========================================== */

    async function openMovieModal(movieId) {
        if (
            !Number.isInteger(Number(movieId)) ||
            Number(movieId) <= 0
        ) {
            return;
        }

        closeMovieModal();

        const requestId = modalRequestId;

        const modal = createElement(
            "div",
            "movie-modal-overlay"
        );

        modal.setAttribute("role", "presentation");

        const dialog = createElement(
            "div",
            "movie-modal-dialog"
        );

        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        dialog.setAttribute(
            "aria-label",
            "Detalhes do filme"
        );

        const closeButton = createElement(
            "button",
            "movie-modal-close",
            "×"
        );

        closeButton.type = "button";

        closeButton.setAttribute(
            "aria-label",
            "Fechar detalhes"
        );

        closeButton.addEventListener(
            "click",
            closeMovieModal
        );

        const loading = createElement(
            "div",
            "movie-modal-loading",
            "Carregando informações do filme..."
        );

        const body = createElement(
            "div",
            "movie-modal-body"
        );

        body.hidden = true;

        dialog.append(
            closeButton,
            loading,
            body
        );

        modal.appendChild(dialog);

        modal.addEventListener("click", event => {
            if (event.target === modal) {
                closeMovieModal();
            }
        });

        document.body.appendChild(modal);

        activeModal = modal;

        document.body.classList.add("movie-modal-open");

        document.addEventListener(
            "keydown",
            handleModalKeyboard
        );

        closeButton.focus();

        try {
            const response = await fetch(
                `${MOVIE_DETAILS_URL}${Number(movieId)}`,
                {
                    credentials: "same-origin"
                }
            );

            let data;

            try {
                data = await response.json();

            } catch {
                throw new Error(
                    "O servidor retornou uma resposta inválida."
                );
            }

            if (!response.ok) {
                throw new Error(
                    data.message ||
                    "Não foi possível carregar os detalhes do filme."
                );
            }

            if (
                requestId !== modalRequestId ||
                activeModal !== modal
            ) {
                return;
            }

            renderMovieDetails(modal, data);

        } catch (error) {
            if (
                requestId !== modalRequestId ||
                activeModal !== modal
            ) {
                return;
            }

            loading.textContent =
                error.message ||
                "Não foi possível carregar as informações.";

            loading.classList.add("movie-modal-error");
        }
    }


    /* ==========================================
       API PÚBLICA
    ========================================== */

    window.MovieMindMovieDetails = {
        open: openMovieModal,
        close: closeMovieModal
    };


    /* ==========================================
       IDENTIFICAR FILMES NOS CARDS
    ========================================== */

    function extractMovieId(card) {
        if (!card) return null;

        const candidates = [card];

        const nested = card.querySelector?.(
            "[data-movie-id], [data-tmdb-id], [data-id], [data-film-id]"
        );

        if (nested) {
            candidates.push(nested);
        }

        for (const candidate of candidates) {
            const values = [
                candidate.dataset?.movieId,
                candidate.dataset?.tmdbId,
                candidate.dataset?.id,
                candidate.getAttribute?.("data-film-id")
            ];

            for (const value of values) {
                const id = Number(value);

                if (
                    Number.isInteger(id) &&
                    id > 0
                ) {
                    return id;
                }
            }
        }

        const idMatch = String(card.id || "").match(
            /(?:movie|film|filme|favorite)[-_]?(\d+)/i
        );

        if (idMatch) {
            const id = Number(idMatch[1]);

            if (
                Number.isInteger(id) &&
                id > 0
            ) {
                return id;
            }
        }

        return null;
    }


    /* ==========================================
       SELETORES DOS CARDS
    ========================================== */

    const MOVIE_CARD_SELECTOR = [
        "[data-movie-id]",
        "[data-tmdb-id]",
        "[data-id]",
        "[data-film-id]",
        "article[data-id]",
        ".movie-card[data-id]",
        ".favorite-card[data-id]",
        '[id^="movie-"]',
        '[id^="film-"]',
        '[id^="favorite-"]',
        ".movie-card",
        ".catalog-card",
        ".catalog-movie-card",
        ".favorite-card",
        ".favorite-movie",
        ".favorite-movie-card",
        ".movie-item",
        ".film-card"
    ].join(",");


    /* ==========================================
       ABERTURA AUTOMÁTICA PELO CLIQUE
    ========================================== */

    // O questionário já possui sua própria ligação de clique.
    if (!document.getElementById("questionnaire")) {

        document.addEventListener("click", event => {
            if (!(event.target instanceof Element)) {
                return;
            }

            const detailControl = event.target.closest(
                "[data-open-movie-details], .movie-details-button, .movie-card-more"
            );

            const card = detailControl
                ? detailControl.closest(MOVIE_CARD_SELECTOR) || detailControl
                : event.target.closest(MOVIE_CARD_SELECTOR);

            if (!card) return;

            // Não abrir ao clicar em botões ou outros controles.
            if (
                !detailControl &&
                event.target.closest(
                    "button, a, input, select, textarea"
                )
            ) {
                return;
            }

            const movieId = extractMovieId(card);

            if (!movieId) return;

            if (
                detailControl ||
                card.matches(MOVIE_CARD_SELECTOR)
            ) {
                event.preventDefault();
                openMovieModal(movieId);
            }
        });
    }

})();