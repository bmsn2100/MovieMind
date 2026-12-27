
const movieGrid = document.getElementById("movie-grid");
const filterButtons = document.querySelectorAll(".filter-btn");

const searchInput = document.getElementById("search-input");
const searchButton = document.getElementById("search-button");


// =====================================
// CARREGAR E EXIBIR FILMES
// =====================================

async function loadMovies(endpoint = "/api/catalog") {
    movieGrid.textContent = "Carregando filmes...";

    try {
        const response = await fetch(endpoint);

        if (!response.ok) {
            throw new Error("Erro ao buscar catálogo.");
        }

        const data = await response.json();

        displayMovies(data.movies);

    } catch (error) {
        console.error(error);

        movieGrid.textContent =
            "Não foi possível carregar os filmes. Tente novamente.";
    }
}


// =====================================
// EXIBIR FILMES NA TELA
// =====================================

function displayMovies(movies) {
    movieGrid.replaceChildren();

    if (!movies || movies.length === 0) {
        movieGrid.textContent = "Nenhum filme encontrado.";
        return;
    }

    movies.forEach(movie => {
        const card = document.createElement("article");
        card.className = "movie-card";

        const title = movie.title || "Título indisponível";

        if (movie.poster_path) {
            const poster = document.createElement("img");

            poster.className = "movie-poster";
            poster.src = `https://image.tmdb.org/t/p/w500${movie.poster_path}`;
            poster.alt = `Pôster de ${title}`;
            poster.loading = "lazy";

            card.appendChild(poster);
        }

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
            movie.genres?.join(", ") || "Gêneros indisponíveis";

        info.append(movieTitle, year, rating, genres);
        card.appendChild(info);

        movieGrid.appendChild(card);
    });
}


// =====================================
// FILTROS DO CATÁLOGO
// =====================================

filterButtons.forEach(button => {
    button.addEventListener("click", () => {

        filterButtons.forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        searchInput.value = "";

        loadMovies(button.dataset.endpoint);
    });
});


// =====================================
// PESQUISA DE FILMES
// =====================================

async function searchMovies() {
    const query = searchInput.value.trim();

    if (!query) {
        loadMovies();
        return;
    }

    movieGrid.textContent = "Pesquisando filmes...";

    filterButtons.forEach(btn => {
        btn.classList.remove("active");
    });

    try {
        const response = await fetch(
            `/api/search?q=${encodeURIComponent(query)}`
        );

        if (!response.ok) {
            throw new Error("Erro ao pesquisar filmes.");
        }

        const data = await response.json();

        displayMovies(data.movies);

    } catch (error) {
        console.error(error);

        movieGrid.textContent =
            "Não foi possível realizar a pesquisa.";
    }
}


searchButton.addEventListener("click", searchMovies);

searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        searchMovies();
    }
});


// =====================================
// CARREGAR CATÁLOGO INICIAL
// =====================================

loadMovies();

