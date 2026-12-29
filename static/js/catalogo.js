
"use strict";

// =====================================
// ELEMENTOS DA PÁGINA
// =====================================

const movieGrid = document.getElementById("movie-grid");
const pagination = document.getElementById("pagination");

const filterButtons = document.querySelectorAll(".filter-btn");
const searchInput = document.getElementById("search-input");
const searchButton = document.getElementById("search-button");

let currentEndpoint = "/api/catalog";
let currentPage = 1;
let totalPages = 1;
let isSearching = false;
let requestController = null;


// =====================================
// SISTEMA DE FAVORITOS
// =====================================

function createFavoriteButton(movie) {
    const button = document.createElement("button");

    button.className = "favorite-btn";
    button.type = "button";
    button.dataset.favoriteId = movie.id;

    button.textContent = "♥";

    button.setAttribute(
        "aria-label",
        "Adicionar aos favoritos"
    );

    button.setAttribute(
        "aria-pressed",
        "false"
    );

    button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        if (
            !window.MovieMindFavorites ||
            typeof window.MovieMindFavorites.toggle !== "function"
        ) {
            console.error("Sistema de favoritos não encontrado.");
            return;
        }

        window.MovieMindFavorites.toggle(movie);
    });

    return button;
}


// =====================================
// CANCELAR REQUISIÇÕES ANTERIORES
// =====================================

function cancelPreviousRequest() {
    if (requestController) {
        requestController.abort();
    }

    requestController = new AbortController();

    return requestController;
}


// =====================================
// VERIFICAR REQUISIÇÃO ATUAL
// =====================================

function isCurrentRequest(controller) {
    return (
        controller === requestController &&
        !controller.signal.aborted
    );
}


// =====================================
// ATUALIZAR PÔSTERES DO BANNER
// =====================================

function updateShowcase(movies) {
    const posters = document.querySelectorAll(
        "[data-showcase-poster]"
    );

    if (!Array.isArray(movies) || posters.length === 0) {
        return;
    }

    const featuredMovies = movies
        .filter(movie => movie && movie.poster_path)
        .slice(0, 3);

    posters.forEach((poster, index) => {
        const movie = featuredMovies[index];

        if (!movie) {
            return;
        }

        const placeholder = poster.querySelector(
            ".showcase-poster-placeholder"
        );

        if (placeholder) {
            placeholder.remove();
        }

        let image = poster.querySelector("img");

        if (!image) {
            image = document.createElement("img");
            poster.appendChild(image);
        }

        image.src =
            `https://image.tmdb.org/t/p/w500${movie.poster_path}`;

        image.alt = `Pôster de ${movie.title || "filme em destaque"}`;
        image.loading = "lazy";

        image.onerror = () => {
            image.remove();
        };
    });
}


// =====================================
// CARREGAR FILMES
// =====================================

async function loadMovies(page = 1) {
    if (!movieGrid || !pagination) {
        return;
    }

    currentPage = page;
    isSearching = false;

    const controller = cancelPreviousRequest();

    movieGrid.textContent = "Carregando filmes...";
    pagination.replaceChildren();

    try {
        const response = await fetch(
            `${currentEndpoint}?page=${page}`,
            {
                method: "GET",
                credentials: "same-origin",
                signal: controller.signal
            }
        );

        // Ignora respostas de requisições antigas.
        if (!isCurrentRequest(controller)) {
            return;
        }

        if (!response.ok) {
            throw new Error("Erro ao buscar catálogo.");
        }

        const data = await response.json();

        // Confere novamente após interpretar a resposta.
        if (!isCurrentRequest(controller)) {
            return;
        }

        if (!Array.isArray(data.movies)) {
            throw new Error("Formato de resposta inválido.");
        }

        totalPages = Math.min(
            Math.max(Number(data.total_pages) || 1, 1),
            500
        );

        displayMovies(data.movies);
        displayPagination();

        // Atualiza o banner somente no catálogo popular.
        if (currentEndpoint === "/api/catalog") {
            updateShowcase(data.movies);
        }

    } catch (error) {
        // Não exibe erros de requisições canceladas
        // nem de solicitações que já ficaram antigas.
        if (
            error.name === "AbortError" ||
            !isCurrentRequest(controller)
        ) {
            return;
        }

        console.error("Erro ao carregar catálogo:", error);

        movieGrid.textContent =
            "Não foi possível carregar os filmes. Tente novamente.";
    }
}


// =====================================
// EXIBIR FILMES
// =====================================

function displayMovies(movies) {
    movieGrid.replaceChildren();

    if (!Array.isArray(movies) || movies.length === 0) {
        const message = document.createElement("p");

        message.className = "empty-message";

        message.textContent = isSearching
            ? "Nenhum filme encontrado. Tente outro título."
            : "Nenhum filme disponível no momento.";

        movieGrid.appendChild(message);

        return;
    }

    movies.forEach(movie => {
        if (!movie || !movie.id) {
            return;
        }

        const card = document.createElement("article");
        card.className = "movie-card";

        // Identificador necessário para abrir os detalhes.
        card.dataset.movieId = movie.id;

        const title = movie.title || "Título indisponível";

        // =====================================
        // PÔSTER E FAVORITOS
        // =====================================

        const posterContainer = document.createElement("div");
        posterContainer.className = "movie-poster-container";

        posterContainer.appendChild(
            createFavoriteButton(movie)
        );

        if (movie.poster_path) {
            const poster = document.createElement("img");

            poster.className = "movie-poster";

            poster.src =
                `https://image.tmdb.org/t/p/w500${movie.poster_path}`;

            poster.alt = `Pôster de ${title}`;
            poster.loading = "lazy";

            poster.addEventListener("error", () => {
                posterContainer.classList.add("no-poster");
                poster.remove();

                posterContainer.appendChild(
                    document.createTextNode("Imagem indisponível")
                );
            }, { once: true });

            posterContainer.appendChild(poster);

        } else {
            posterContainer.classList.add("no-poster");

            const placeholder = document.createElement("span");
            placeholder.textContent = "Pôster indisponível";

            posterContainer.appendChild(placeholder);
        }

        card.appendChild(posterContainer);


        // =====================================
        // INFORMAÇÕES DO FILME
        // =====================================

        const info = document.createElement("div");
        info.className = "movie-info";

        const movieTitle = document.createElement("h3");
        movieTitle.textContent = title;


        // Ano de lançamento.
        const year = document.createElement("p");
        year.className = "movie-year";

        year.textContent = movie.release_date
            ? movie.release_date.slice(0, 4)
            : "Ano indisponível";


        // Avaliação.
        const rating = document.createElement("p");
        rating.className = "movie-rating";

        rating.textContent =
            `★ ${Number(movie.vote_average || 0).toFixed(1)}`;


        // Agrupamento do ano e da avaliação.
        const metadata = document.createElement("div");
        metadata.className = "movie-metadata";

        metadata.append(year, rating);


        // Gêneros.
        const genres = document.createElement("p");
        genres.className = "movie-genres";

        genres.textContent =
            Array.isArray(movie.genres) && movie.genres.length
                ? movie.genres.join(", ")
                : "Gêneros indisponíveis";


        info.append(
            movieTitle,
            metadata,
            genres
        );

        card.appendChild(info);
        movieGrid.appendChild(card);
    });


    // =====================================
    // SINCRONIZAR CORAÇÕES
    // =====================================

    window.MovieMindFavorites?.updateButtons(movieGrid);
}


// =====================================
// PAGINAÇÃO
// =====================================

function displayPagination() {
    pagination.replaceChildren();

    if (isSearching || totalPages <= 1) {
        return;
    }

    const previousButton = document.createElement("button");

    previousButton.textContent = "← Anterior";
    previousButton.disabled = currentPage === 1;

    previousButton.addEventListener("click", () => {
        if (currentPage > 1) {
            loadMovies(currentPage - 1);
        }
    });


    const pageInfo = document.createElement("span");

    pageInfo.textContent =
        `Página ${currentPage} de ${totalPages}`;


    const nextButton = document.createElement("button");

    nextButton.textContent = "Próxima →";
    nextButton.disabled = currentPage >= totalPages;

    nextButton.addEventListener("click", () => {
        if (currentPage < totalPages) {
            loadMovies(currentPage + 1);
        }
    });

    pagination.append(
        previousButton,
        pageInfo,
        nextButton
    );
}


// =====================================
// FILTROS
// =====================================

filterButtons.forEach(button => {
    button.addEventListener("click", () => {

        filterButtons.forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        currentEndpoint = button.dataset.endpoint;

        searchInput.value = "";

        loadMovies(1);
    });
});


// =====================================
// PESQUISA
// =====================================

async function searchMovies() {
    if (!searchInput || !movieGrid || !pagination) {
        return;
    }

    const query = searchInput.value.trim();

    if (!query) {
        const activeFilter = document.querySelector(
            ".filter-btn.active"
        );

        if (!activeFilter) {
            filterButtons[0]?.classList.add("active");
            currentEndpoint = "/api/catalog";
        }

        loadMovies(1);
        return;
    }

    isSearching = true;

    const controller = cancelPreviousRequest();

    movieGrid.textContent = "Pesquisando filmes...";
    pagination.replaceChildren();

    filterButtons.forEach(button => {
        button.classList.remove("active");
    });

    try {
        const response = await fetch(
            `/api/search?q=${encodeURIComponent(query)}`,
            {
                method: "GET",
                credentials: "same-origin",
                signal: controller.signal
            }
        );

        // Ignora respostas de pesquisas antigas.
        if (!isCurrentRequest(controller)) {
            return;
        }

        if (!response.ok) {
            throw new Error("Erro ao pesquisar filmes.");
        }

        const data = await response.json();

        // Confere novamente após interpretar a resposta.
        if (!isCurrentRequest(controller)) {
            return;
        }

        if (!Array.isArray(data.movies)) {
            throw new Error("Formato de resposta inválido.");
        }

        displayMovies(data.movies);

    } catch (error) {
        if (
            error.name === "AbortError" ||
            !isCurrentRequest(controller)
        ) {
            return;
        }

        console.error("Erro na pesquisa:", error);

        movieGrid.textContent =
            "Não foi possível realizar a pesquisa. Tente novamente.";
    }
}


// =====================================
// EVENTOS DA PESQUISA
// =====================================

if (searchButton) {
    searchButton.addEventListener("click", searchMovies);
}

if (searchInput) {
    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            searchMovies();
        }
    });
}


// =====================================
// INICIALIZAÇÃO
// =====================================

if (movieGrid && pagination) {
    loadMovies(1);
}