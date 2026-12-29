
"use strict";

const featuredMovies = document.getElementById("featured-movies");


// =====================================
// CRIAR BOTÃO DE FAVORITOS
// =====================================

function createFavoriteButton(movie) {
    const button = document.createElement("button");

    button.className = "favorite-btn";
    button.type = "button";
    button.dataset.favoriteId = movie.id;

    button.setAttribute("aria-label", "Adicionar aos favoritos");
    button.setAttribute("aria-pressed", "false");

    button.textContent = "♥";

    button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        if (
            !window.MovieMindFavorites ||
            typeof window.MovieMindFavorites.toggle !== "function"
        ) {
            console.error("Sistema de favoritos indisponível.");
            return;
        }

        window.MovieMindFavorites.toggle(movie);
    });

    return button;
}


// =====================================
// CARREGAR FILMES EM DESTAQUE
// =====================================

async function loadFeaturedMovies() {
    if (!featuredMovies) {
        return;
    }

    featuredMovies.textContent = "Carregando filmes...";

    try {
        const response = await fetch("/api/catalog", {
            method: "GET",
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Erro ao buscar filmes.");
        }

        const data = await response.json();

        if (!Array.isArray(data.movies)) {
            throw new Error("Formato de resposta inválido.");
        }

        displayFeaturedMovies(data.movies.slice(0, 10));

    } catch (error) {
        console.error("Erro ao carregar filmes:", error);

        featuredMovies.textContent =
            "Não foi possível carregar os filmes. Tente novamente.";
    }
}


// =====================================
// EXIBIR FILMES
// =====================================

function displayFeaturedMovies(movies) {
    featuredMovies.replaceChildren();

    if (!Array.isArray(movies) || movies.length === 0) {
        featuredMovies.textContent = "Nenhum filme encontrado.";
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
                poster.remove();

                posterContainer.classList.add("no-poster");

                posterContainer.appendChild(
                    document.createTextNode("Imagem indisponível")
                );
            }, { once: true });

            posterContainer.appendChild(poster);

        } else {
            posterContainer.classList.add("no-poster");

            posterContainer.appendChild(
                document.createTextNode("Pôster indisponível")
            );
        }

        card.appendChild(posterContainer);


        // =====================================
        // INFORMAÇÕES DO FILME
        // =====================================

        const info = document.createElement("div");
        info.className = "movie-info";

        const movieTitle = document.createElement("h3");
        movieTitle.textContent = title;

        const year = document.createElement("p");
        year.className = "movie-year";

        year.textContent = movie.release_date
            ? movie.release_date.slice(0, 4)
            : "Ano indisponível";

        const rating = document.createElement("p");
        rating.className = "movie-rating";

        rating.textContent =
            `★ ${Number(movie.vote_average || 0).toFixed(1)}`;

        const genres = document.createElement("p");
        genres.className = "movie-genres";

        genres.textContent =
            Array.isArray(movie.genres) && movie.genres.length
                ? movie.genres.join(", ")
                : "Gêneros indisponíveis";

        info.append(
            movieTitle,
            year,
            rating,
            genres
        );

        card.appendChild(info);

        featuredMovies.appendChild(card);
    });


    // =====================================
    // ATUALIZAR ESTADO DOS CORAÇÕES
    // =====================================

    window.MovieMindFavorites?.updateButtons(featuredMovies);
}


// =====================================
// INICIALIZAÇÃO
// =====================================

loadFeaturedMovies();