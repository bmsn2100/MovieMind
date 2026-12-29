
/* ==========================================
   MOVIEMIND — QUESTIONÁRIO E RECOMENDAÇÕES
========================================== */

(() => {
    "use strict";

    /* ==========================================
       1. CONFIGURAÇÕES
    ========================================== */

    const API_URL = "/api/recommendations";
    const FEEDBACK_URL = "/api/feedback";
    const MOVIE_DETAILS_URL = "/api/movie/";
    const MOVIES_PER_PAGE = 10;
    const RECOMMENDATIONS_URL = "/recomendacoes";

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

    const questions = [
        {
            id: "genres",
            title: "Quais gêneros você mais gosta?",
            description: "Escolha os estilos de filme que mais chamam sua atenção.",
            type: "multiple",
            options: [
                "Ação", "Aventura", "Animação", "Comédia",
                "Crime", "Documentário", "Drama", "Família",
                "Fantasia", "História", "Música", "Mistério",
                "Romance", "Ficção científica", "Thriller",
                "Guerra", "Faroeste", "Terror"
            ]
        },
        {
            id: "mood",
            title: "Que tipo de experiência você procura?",
            description: "Pense na sensação que gostaria de ter durante o filme.",
            type: "single",
            options: [
                "Algo divertido e descontraído",
                "Uma história emocionante",
                "Suspense e tensão",
                "Uma experiência intensa",
                "Algo inspirador",
                "Uma história surpreendente",
                "Não tenho preferência"
            ]
        },
        {
            id: "pacing",
            title: "Qual ritmo combina mais com você?",
            description: "Cada filme tem seu próprio jeito de contar uma história.",
            type: "single",
            options: [
                "Ritmo acelerado e muita ação",
                "Ritmo equilibrado",
                "História mais lenta e desenvolvida",
                "Não tenho preferência"
            ]
        },
        {
            id: "themes",
            title: "Quais temas despertam seu interesse?",
            description: "Escolha assuntos que você gosta de encontrar nas histórias.",
            type: "multiple",
            options: [
                "Amizade", "Família", "Superação", "Mistérios",
                "Viagens e descobertas", "Tecnologia",
                "Universos fantásticos", "Investigação",
                "Sobrevivência", "Esportes",
                "História e sociedade",
                "Não tenho preferência"
            ]
        },
        {
            id: "era",
            title: "Você prefere filmes de alguma época?",
            description: "Escolha uma época ou deixe o MovieMind decidir.",
            type: "single",
            options: [
                "Clássicos",
                "Anos 1980 e 1990",
                "Anos 2000",
                "Anos 2010",
                "Lançamentos recentes",
                "Não tenho preferência"
            ]
        },
        {
            id: "runtime",
            title: "Qual duração você prefere?",
            description: "Isso ajuda a entender o tipo de filme que procura.",
            type: "single",
            options: [
                "Curtos — até 90 minutos",
                "Médios — de 90 a 120 minutos",
                "Longos — mais de 120 minutos",
                "Não tenho preferência"
            ]
        },
        {
            id: "experience",
            title: "Que tipo de filme você gostaria de descobrir?",
            description: "Escolha o que mais combina com sua vontade de assistir a algo novo.",
            type: "single",
            options: [
                "Filmes parecidos com os que já gosto",
                "Filmes diferentes do meu costume",
                "Histórias criativas e surpreendentes",
                "Filmes aclamados pelo público e pela crítica",
                "Uma mistura de vários estilos",
                "Não tenho preferência"
            ]
        }
    ];


    /* ==========================================
       2. ELEMENTOS E ESTADO
    ========================================== */

    const section = document.getElementById("questionnaire");
    const content = document.querySelector(".questionnaire-content");

    if (!section || !content) {
        return;
    }

    let currentQuestion = 0;
    let answers = {};
    let recommendedMovies = [];
    let visibleMovies = MOVIES_PER_PAGE;
    let lastMessage = "";
    let activeModal = null;
    let modalRequestId = 0;
    let userFeedback = {};

    function resetAnswers() {
        answers = {};

        questions.forEach(question => {
            answers[question.id] =
                question.type === "multiple" ? [] : "";
        });
    }

    resetAnswers();


    /* ==========================================
       3. FUNÇÕES AUXILIARES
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

    function readStoredFavorites() {
        try {
            const stored = localStorage.getItem("moviemind_favorites");
            const parsed = stored ? JSON.parse(stored) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.warn("Não foi possível ler os favoritos salvos.", error);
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
                if (Array.isArray(favorites)) return favorites;
            }
        } catch (error) {
            console.warn("O módulo de favoritos não pôde ser consultado.", error);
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
                ? favorites.filter(favorite => Number(favorite.id) !== favoriteData.id)
                : [...favorites, favoriteData];

            localStorage.setItem(
                "moviemind_favorites",
                JSON.stringify(updatedFavorites)
            );

            window.dispatchEvent(new CustomEvent("moviemind:favorites-changed", {
                detail: { favorites: updatedFavorites }
            }));

            return !alreadyFavorite;
        } catch (error) {
            console.error("Não foi possível atualizar os favoritos.", error);
            return isMovieFavorite(favoriteData.id);
        }
    }

    function getPreferences() {
        const preferences = {};

        questions.forEach(question => {
            const answer = answers[question.id];
            const values = Array.isArray(answer)
                ? answer
                : answer ? [answer] : [];

            preferences[question.id] = values.filter(
                value => value !== "Não tenho preferência"
            );
        });

        return preferences;
    }

    function hasAnyPreference() {
        return Object.values(getPreferences()).some(values => values.length > 0);
    }

    function exitQuestionnaire() {
        closeMovieModal();
        window.location.href = RECOMMENDATIONS_URL;
    }

    function createExitButton(text = "Sair do questionário") {
        const button = createElement("button", "quiz-exit", text);
        button.type = "button";
        button.addEventListener("click", exitQuestionnaire);
        return button;
    }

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
        return Number.isFinite(number) ? number.toLocaleString("pt-BR") : "0";
    }

    function createImage(url, alt, className) {
        const image = createElement("img", className);
        image.src = url;
        image.alt = alt || "";
        image.loading = "lazy";
        image.addEventListener("error", () => image.remove(), { once: true });
        return image;
    }


    /* ==========================================
       4. INICIALIZAÇÃO E REINÍCIO
    ========================================== */

    function startQuestionnaire() {
        closeMovieModal();
        currentQuestion = 0;
        recommendedMovies = [];
        visibleMovies = MOVIES_PER_PAGE;
        lastMessage = "";
        userFeedback = {};
        resetAnswers();
        renderQuestion();
    }

    renderQuestion();


    /* ==========================================
       5. SELEÇÃO DAS RESPOSTAS
    ========================================== */

    function selectOption(question, option) {
        if (question.type === "single") {
            answers[question.id] = answers[question.id] === option ? "" : option;
        } else {
            const selected = answers[question.id];

            if (option === "Não tenho preferência") {
                answers[question.id] = selected.includes(option) ? [] : [option];
            } else {
                const filtered = selected.filter(
                    item => item !== "Não tenho preferência"
                );

                answers[question.id] = filtered.includes(option)
                    ? filtered.filter(item => item !== option)
                    : [...filtered, option];
            }
        }

        renderQuestion();
    }

    function isSelected(question, option) {
        const answer = answers[question.id];
        return Array.isArray(answer) ? answer.includes(option) : answer === option;
    }

    function hasAnswered(question) {
        const answer = answers[question.id];
        return Array.isArray(answer) ? answer.length > 0 : Boolean(answer);
    }


    /* ==========================================
       6. RENDERIZAÇÃO DAS PERGUNTAS
    ========================================== */

    function renderQuestion(message = "") {
        content.innerHTML = "";

        const question = questions[currentQuestion];
        const container = createElement("div", "quiz-container");
        const header = createElement("div", "quiz-header");
        const tag = createElement("span", "section-tag", "SUA EXPERIÊNCIA COMEÇA AGORA");
        const progressText = createElement(
            "p",
            "quiz-progress-text",
            `PERGUNTA ${String(currentQuestion + 1).padStart(2, "0")} DE ${String(questions.length).padStart(2, "0")}`
        );
        const progressTrack = createElement("div", "quiz-progress-track");
        const progressBar = createElement("div", "quiz-progress-bar");

        progressBar.style.width = `${((currentQuestion + 1) / questions.length) * 100}%`;
        progressTrack.appendChild(progressBar);
        header.append(tag, progressText, progressTrack);

        const title = createElement("h2", "quiz-title", question.title);
        const description = createElement("p", "quiz-description", question.description);
        const options = createElement("div", "quiz-options");
        options.setAttribute("aria-label", question.title);

        question.options.forEach((option, index) => {
            const selected = isSelected(question, option);
            const button = createElement(
                "button",
                `quiz-option${selected ? " selected" : ""}`
            );

            button.type = "button";
            button.setAttribute("aria-pressed", String(selected));

            const number = createElement(
                "span",
                "quiz-option-number",
                String(index + 1).padStart(2, "0")
            );
            const label = createElement("span", "quiz-option-label", option);
            const check = createElement("span", "quiz-option-check", selected ? "✓" : "+");

            button.append(number, label, check);
            button.addEventListener("click", () => selectOption(question, option));
            options.appendChild(button);
        });

        const hint = createElement(
            "p",
            "quiz-hint",
            question.type === "multiple"
                ? "Você pode selecionar mais de uma opção."
                : "Selecione a opção que mais combina com você."
        );

        const navigation = createElement("div", "quiz-navigation");
        const backButton = createElement("button", "quiz-back", "← Voltar");
        backButton.type = "button";
        backButton.disabled = currentQuestion === 0;
        backButton.addEventListener("click", () => {
            if (currentQuestion > 0) {
                currentQuestion--;
                renderQuestion();
            }
        });

        const exitButton = createExitButton();
        const nextButton = createElement(
            "button",
            "quiz-next",
            currentQuestion === questions.length - 1
                ? "Encontrar meus filmes →"
                : "Continuar →"
        );
        nextButton.type = "button";
        nextButton.addEventListener("click", () => {
            if (!hasAnswered(question)) {
                renderQuestion("Escolha uma opção para continuar.");
                return;
            }

            if (currentQuestion < questions.length - 1) {
                currentQuestion++;
                renderQuestion();
            } else {
                generateRecommendations();
            }
        });

        navigation.append(backButton, exitButton, nextButton);
        container.append(header, title, description, options, hint);

        if (message) {
            container.appendChild(createElement("p", "quiz-message", message));
        }

        container.appendChild(navigation);
        content.appendChild(container);
    }


    /* ==========================================
       7. CARREGAMENTO
    ========================================== */

    function renderLoading() {
        content.innerHTML = "";

        const loading = createElement("div", "recommendation-loading");
        const symbol = createElement("div", "loading-symbol", "✦");
        const title = createElement("h2", "", "Encontrando filmes para você...");
        const description = createElement(
            "p",
            "",
            "Estamos analisando suas preferências e preparando uma seleção especial."
        );
        const track = createElement("div", "loading-track");
        const bar = createElement("div", "loading-bar");

        track.appendChild(bar);
        loading.append(symbol, title, description, track, createExitButton());
        content.appendChild(loading);
    }


    /* ==========================================
       8. GERAR RECOMENDAÇÕES
    ========================================== */

    async function generateRecommendations() {
        const favorites = getFavorites();

        if (!hasAnyPreference() && favorites.length === 0) {
            renderQuestion(
                "Escolha pelo menos uma preferência ou adicione filmes aos seus favoritos."
            );
            return;
        }

        renderLoading();

        try {
            const response = await fetch(API_URL, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    preferences: getPreferences(),
                    favorites
                })
            });

            let data;
            try {
                data = await response.json();
            } catch {
                throw new Error("O servidor retornou uma resposta inválida.");
            }

            if (!response.ok) {
                throw new Error(data.message || "Não foi possível gerar as recomendações.");
            }

            recommendedMovies = Array.isArray(data.movies) ? data.movies : [];
            userFeedback = (
                data.user_feedback && typeof data.user_feedback === "object"
            ) ? data.user_feedback : {};

            visibleMovies = MOVIES_PER_PAGE;
            lastMessage = data.message || "";
            renderRecommendations();
        } catch (error) {
            console.error("MovieMind:", error);
            renderError(error.message || "Ocorreu um problema ao buscar seus filmes.");
        }
    }


    /* ==========================================
       9. AVALIAR RECOMENDAÇÕES
    ========================================== */

    async function submitMovieFeedback(movieId, vote, buttons) {
        const previousVote = userFeedback[String(movieId)] || "";
        buttons.forEach(button => { button.disabled = true; });

        try {
            const response = await fetch(FEEDBACK_URL, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ movie_id: Number(movieId), vote })
            });

            let data;
            try {
                data = await response.json();
            } catch {
                throw new Error("O servidor retornou uma resposta inválida.");
            }

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Não foi possível registrar sua avaliação.");
            }

            userFeedback[String(movieId)] = vote;
            buttons.forEach(button => {
                const selected = button.dataset.vote === vote;
                button.classList.toggle("selected", selected);
                button.setAttribute("aria-pressed", String(selected));
            });
        } catch (error) {
            console.error("MovieMind — avaliação:", error);
            buttons.forEach(button => {
                const selected = button.dataset.vote === previousVote;
                button.classList.toggle("selected", selected);
                button.setAttribute("aria-pressed", String(selected));
            });
            window.alert(
                error.message || "Não foi possível salvar sua avaliação. Tente novamente."
            );
        } finally {
            buttons.forEach(button => { button.disabled = false; });
        }
    }

    function createFeedbackControls(movie) {
        const container = createElement("div", "movie-feedback");
        const label = createElement(
            "span",
            "movie-feedback-label",
            "Essa recomendação combina com você?"
        );
        const actions = createElement("div", "movie-feedback-actions");
        const currentVote = userFeedback[String(movie.id)] || "";

        const likeButton = createElement(
            "button",
            `movie-feedback-button movie-feedback-like${currentVote === "like" ? " selected" : ""}`,
            "👍 Gostei"
        );
        const dislikeButton = createElement(
            "button",
            `movie-feedback-button movie-feedback-dislike${currentVote === "dislike" ? " selected" : ""}`,
            "👎 Não gostei"
        );
        const buttons = [likeButton, dislikeButton];

        buttons.forEach(button => {
            button.type = "button";
            button.dataset.vote = button === likeButton ? "like" : "dislike";
            button.setAttribute(
                "aria-pressed",
                String(button.dataset.vote === currentVote)
            );

            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();

                const vote = button.dataset.vote;
                if (userFeedback[String(movie.id)] === vote) return;
                submitMovieFeedback(movie.id, vote, buttons);
            });
        });

        actions.append(likeButton, dislikeButton);
        container.append(label, actions);
        return container;
    }


    /* ==========================================
       10. ERROS
    ========================================== */

    function renderError(message) {
        content.innerHTML = "";
        const box = createElement("div", "recommendation-error");
        const title = createElement("h2", "", "Não conseguimos concluir sua seleção.");
        const description = createElement("p", "", message);
        const retry = createElement("button", "quiz-next", "Tentar novamente");
        retry.type = "button";
        retry.addEventListener("click", generateRecommendations);

        const back = createElement("button", "quiz-back", "Voltar ao questionário");
        back.type = "button";
        back.addEventListener("click", renderQuestion);

        box.append(title, description, retry, back, createExitButton());
        content.appendChild(box);
    }


    /* ==========================================
       11. RESULTADOS
    ========================================== */

    function renderRecommendations() {
        content.innerHTML = "";
        const container = createElement("div", "recommendation-results");
        const heading = createElement("div", "recommendation-results-heading");
        const tag = createElement("span", "section-tag", "SUA SELEÇÃO PERSONALIZADA");
        const title = createElement("h2", "", "Histórias que combinam com você.");
        const description = createElement(
            "p",
            "",
            lastMessage || "Confira os filmes selecionados com base nas suas preferências."
        );

        heading.append(tag, title, description);
        container.appendChild(heading);

        if (recommendedMovies.length === 0) {
            const empty = createElement("div", "recommendation-empty");
            empty.append(
                createElement("h2", "", "Não encontramos filmes para essas preferências."),
                createElement(
                    "p",
                    "",
                    "Experimente alterar algumas respostas para ampliar sua seleção."
                )
            );

            const restart = createElement("button", "quiz-next", "Refazer questionário");
            restart.type = "button";
            restart.addEventListener("click", startQuestionnaire);
            empty.append(restart, createExitButton("Página de recomendações"));
            container.appendChild(empty);
            content.appendChild(container);
            return;
        }

        const count = createElement(
            "p",
            "recommendation-count",
            `${recommendedMovies.length} filmes encontrados`
        );
        const grid = createElement("div", "recommendation-movies-grid");
        const moviesToShow = recommendedMovies.slice(0, visibleMovies);

        moviesToShow.forEach((movie, index) => {
            grid.appendChild(createMovieCard(movie, index));
        });

        container.append(count, grid);

        if (visibleMovies < recommendedMovies.length) {
            const moreContainer = createElement("div", "recommendation-more");
            const more = createElement("button", "load-more-recommendations", "Carregar mais filmes");
            more.type = "button";
            more.addEventListener("click", () => {
                visibleMovies += MOVIES_PER_PAGE;
                renderRecommendations();
            });
            moreContainer.appendChild(more);
            container.appendChild(moreContainer);
        }

        const footer = createElement("div", "recommendation-results-footer");
        const restart = createElement("button", "restart-questionnaire", "↻ Refazer questionário");
        restart.type = "button";
        restart.addEventListener("click", startQuestionnaire);
        footer.append(restart, createExitButton("Página de recomendações"));

        container.appendChild(footer);
        content.appendChild(container);
    }


    /* ==========================================
       12. CARDS DE FILMES
    ========================================== */

    function createMovieCard(movie, index) {
        const card = createElement("article", "recommendation-movie-card");
        card.style.setProperty("--card-index", Math.min(index, 9));

        const posterContainer = createElement("div", "recommendation-poster-container");
        posterContainer.tabIndex = 0;
        posterContainer.setAttribute("role", "button");
        posterContainer.setAttribute(
            "aria-label",
            `Ver detalhes de ${movie.title || "filme"}`
        );

        if (movie.poster_path) {
            const poster = createElement("img", "recommendation-movie-poster");
            poster.alt = movie.title ? `Pôster de ${movie.title}` : "Pôster indisponível";
            poster.loading = "lazy";
            poster.src = `https://image.tmdb.org/t/p/w500${movie.poster_path}`;
            poster.addEventListener("error", () => {
                poster.remove();
                posterContainer.appendChild(
                    createElement("div", "poster-placeholder", "Pôster indisponível")
                );
            }, { once: true });
            posterContainer.appendChild(poster);
        } else {
            posterContainer.appendChild(
                createElement("div", "poster-placeholder", "Pôster indisponível")
            );
        }

        const contentBox = createElement("div", "recommendation-movie-info");
        contentBox.tabIndex = 0;
        contentBox.setAttribute("role", "button");
        contentBox.setAttribute(
            "aria-label",
            `Ver detalhes de ${movie.title || "filme"}`
        );

        const title = createElement(
            "h3",
            "recommendation-movie-title",
            movie.title || "Filme sem título"
        );
        const year = movie.release_date
            ? movie.release_date.substring(0, 4)
            : "Ano desconhecido";
        const rating = Number(movie.vote_average);
        const metadata = createElement("div", "recommendation-movie-metadata");
        const yearElement = createElement("span", "movie-year", year);
        const separator = createElement("span", "movie-separator", "•");
        const ratingElement = createElement(
            "span",
            "movie-rating",
            Number.isFinite(rating) && rating > 0
                ? `★ ${rating.toFixed(1)}`
                : "Sem avaliação"
        );

        metadata.append(yearElement, separator, ratingElement);
        const overview = createElement(
            "p",
            "recommendation-movie-overview",
            movie.overview || "Sinopse não disponível."
        );
        const more = createElement("span", "movie-card-more", "Ver detalhes →");
        contentBox.append(title, metadata, overview, more);

        const openDetails = () => openMovieModal(movie.id);
        posterContainer.addEventListener("click", openDetails);
        contentBox.addEventListener("click", openDetails);

        [posterContainer, contentBox].forEach(element => {
            element.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openDetails();
                }
            });
        });

        card.append(posterContainer, contentBox, createFeedbackControls(movie));
        return card;
    }


    /* ==========================================
       13. JANELA DE DETALHES
    ========================================== */

    function closeMovieModal() {
        modalRequestId++;
        if (!activeModal) return;

        activeModal.remove();
        activeModal = null;
        document.body.classList.remove("movie-modal-open");
        document.removeEventListener("keydown", handleModalKeyboard);
    }

    function handleModalKeyboard(event) {
        if (event.key === "Escape") closeMovieModal();
    }

    function createModalSection(title, className = "") {
        const sectionElement = createElement(
            "section",
            `movie-modal-section ${className}`.trim()
        );
        sectionElement.appendChild(
            createElement("h3", "movie-modal-section-title", title)
        );
        return sectionElement;
    }

    function updateFavoriteButton(button, isFavorite) {
        button.classList.toggle("is-favorite", isFavorite);
        button.setAttribute("aria-pressed", String(isFavorite));
        button.setAttribute(
            "aria-label",
            isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"
        );

        const icon = button.querySelector(".movie-modal-favorite-icon");

        if (icon) {
            icon.innerHTML = isFavorite
                ? FAVORITE_HEART_SVG
                : "♡";

            icon.classList.toggle("is-filled", isFavorite);
        }
    }

    function createFavoriteButton(movie) {
        const button = createElement("button", "movie-modal-favorite");
        button.type = "button";

        const icon = createElement("span", "movie-modal-favorite-icon", "♡");
        icon.setAttribute("aria-hidden", "true");
        button.appendChild(icon);

        updateFavoriteButton(button, isMovieFavorite(movie.id));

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

    function createProviderGroup(title, providers) {
        const group = createElement("div", "movie-provider-group");
        group.appendChild(createElement("h4", "movie-provider-heading", title));

        if (!Array.isArray(providers) || providers.length === 0) {
            group.appendChild(
                createElement("p", "movie-provider-empty", "Nenhuma opção informada.")
            );
            return group;
        }

        const list = createElement("div", "movie-provider-list");
        providers.forEach(provider => {
            const providerName = provider.name || "Plataforma";
            const normalizedName = providerName.toLocaleLowerCase("pt-BR");
            const isHboAmazon = normalizedName.includes("hbo max amazon channel");
            const item = createElement(
                "div",
                `movie-provider-item${isHboAmazon ? " movie-provider-item--wide-logo" : ""}`
            );

            if (provider.logo) {
                item.appendChild(
                    createImage(provider.logo, `Logo ${providerName}`, "movie-provider-logo")
                );
            }

            const name = createElement("span", "movie-provider-name", providerName);
            name.title = providerName;
            item.appendChild(name);
            list.appendChild(item);
        });

        group.appendChild(list);
        return group;
    }


    /* ==========================================
       14. RENDERIZAR DETALHES DO FILME
    ========================================== */

    function renderMovieDetails(modal, movie) {
        const body = modal.querySelector(".movie-modal-body");
        if (!body) return;
        body.innerHTML = "";

        /* CAPA */
        const hero = createElement("div", "movie-modal-hero");
        if (movie.backdrop_path) {
            hero.style.backgroundImage =
                `linear-gradient(90deg, rgba(8,11,20,.97), rgba(8,11,20,.55)), url("https://image.tmdb.org/t/p/w1280${movie.backdrop_path}")`;
        }

        const heroContent = createElement("div", "movie-modal-hero-content");
        const title = createElement(
            "h2",
            "movie-modal-title",
            movie.title || "Filme sem título"
        );
        const originalTitle = movie.original_title && movie.original_title !== movie.title
            ? createElement("p", "movie-modal-original-title", movie.original_title)
            : null;
        const metadata = createElement("div", "movie-modal-metadata");
        const year = movie.release_date
            ? movie.release_date.substring(0, 4)
            : "Ano desconhecido";

        metadata.append(
            createElement("span", "", year),
            createElement("span", "", formatRuntime(movie.runtime))
        );

        const rating = Number(movie.vote_average);
        if (rating > 0) {
            metadata.appendChild(
                createElement("span", "movie-modal-rating", `★ ${rating.toFixed(1)} / 10`)
            );
        }

        heroContent.appendChild(title);
        if (originalTitle) heroContent.appendChild(originalTitle);
        heroContent.appendChild(metadata);
        hero.append(heroContent, createFavoriteButton(movie));
        body.appendChild(hero);

        /* PÔSTER E INFORMAÇÕES */
        const detailsGrid = createElement("div", "movie-modal-details-grid");
        const posterColumn = createElement("div", "movie-modal-poster-column");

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
        const information = createElement("div", "movie-modal-information");

        /* SINOPSE */
        const synopsis = createModalSection("Sinopse");
        synopsis.appendChild(
            createElement(
                "p",
                "movie-modal-overview",
                movie.overview || "Sinopse não disponível em português."
            )
        );
        information.appendChild(synopsis);

        /* GÊNEROS */
        const genres = createModalSection("Gêneros");
        if (Array.isArray(movie.genres) && movie.genres.length > 0) {
            const genreList = createElement("div", "movie-modal-tags");
            movie.genres.forEach(genre => {
                genreList.appendChild(createElement("span", "movie-modal-tag", genre));
            });
            genres.appendChild(genreList);
        } else {
            genres.appendChild(
                createElement("p", "movie-modal-muted", "Gêneros não informados.")
            );
        }
        information.appendChild(genres);

        /* DIREÇÃO */
        const directorSection = createModalSection("Direção");
        if (Array.isArray(movie.directors) && movie.directors.length > 0) {
            directorSection.appendChild(
                createElement("p", "movie-modal-detail-line", movie.directors.join(", "))
            );
        } else {
            directorSection.appendChild(
                createElement("p", "movie-modal-muted", "Informação de direção não disponível.")
            );
        }
        information.appendChild(directorSection);

        /* INFORMAÇÕES */
        const extra = createModalSection("Informações");
        extra.append(
            createElement("p", "movie-modal-detail-line", `Lançamento: ${formatDate(movie.release_date)}`),
            createElement("p", "movie-modal-detail-line", `Duração: ${formatRuntime(movie.runtime)}`),
            createElement("p", "movie-modal-detail-line", `Avaliações: ${formatNumber(movie.vote_count)}`)
        );
        information.appendChild(extra);

        detailsGrid.appendChild(information);
        body.appendChild(detailsGrid);

        /* ELENCO */
        const castSection = createModalSection("Elenco principal");
        if (Array.isArray(movie.cast) && movie.cast.length > 0) {
            const castList = createElement("div", "movie-cast-list");
            movie.cast.forEach(person => {
                const item = createElement("div", "movie-cast-item");
                if (person.photo) {
                    item.appendChild(
                        createImage(person.photo, person.name, "movie-cast-photo")
                    );
                } else {
                    item.appendChild(
                        createElement("div", "movie-cast-photo-placeholder", "?")
                    );
                }

                const text = createElement("div", "movie-cast-text");
                text.appendChild(
                    createElement("strong", "", person.name || "Nome não informado")
                );
                if (person.character) {
                    text.appendChild(createElement("span", "", person.character));
                }
                item.appendChild(text);
                castList.appendChild(item);
            });
            castSection.appendChild(castList);
        } else {
            castSection.appendChild(
                createElement("p", "movie-modal-muted", "Informações de elenco não disponíveis.")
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
            createProviderGroup("Streaming", providers.streaming),
            createProviderGroup("Aluguel", providers.rent),
            createProviderGroup("Compra", providers.buy)
        );

        const hasProviders = [
            providers.streaming,
            providers.rent,
            providers.buy
        ].some(list => Array.isArray(list) && list.length > 0);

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
            const link = createElement("a", "movie-watch-link", "Consultar disponibilidade no TMDB ↗");
            link.href = providers.link;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            watchSection.appendChild(link);
        }
        body.appendChild(watchSection);

        /* REMOVE O CARREGAMENTO APÓS O SUCESSO */
        modal.querySelector(".movie-modal-loading")?.remove();
        body.hidden = false;
    }


    /* ==========================================
       15. ABRIR DETALHES
    ========================================== */

    async function openMovieModal(movieId) {
        if (!Number.isInteger(Number(movieId)) || Number(movieId) <= 0) {
            return;
        }

        closeMovieModal();
        const requestId = modalRequestId;
        const modal = createElement("div", "movie-modal-overlay");
        modal.setAttribute("role", "presentation");

        const dialog = createElement("div", "movie-modal-dialog");
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        dialog.setAttribute("aria-label", "Detalhes do filme");

        const closeButton = createElement("button", "movie-modal-close", "×");
        closeButton.type = "button";
        closeButton.setAttribute("aria-label", "Fechar detalhes");
        closeButton.addEventListener("click", closeMovieModal);

        const loading = createElement(
            "div",
            "movie-modal-loading",
            "Carregando informações do filme..."
        );
        const body = createElement("div", "movie-modal-body");
        body.hidden = true;
        dialog.append(closeButton, loading, body);
        modal.appendChild(dialog);

        modal.addEventListener("click", event => {
            if (event.target === modal) closeMovieModal();
        });

        document.body.appendChild(modal);
        activeModal = modal;
        document.body.classList.add("movie-modal-open");
        document.addEventListener("keydown", handleModalKeyboard);
        closeButton.focus();

        try {
            const response = await fetch(
                `${MOVIE_DETAILS_URL}${Number(movieId)}`,
                { credentials: "same-origin" }
            );

            let data;
            try {
                data = await response.json();
            } catch {
                throw new Error("O servidor retornou uma resposta inválida.");
            }

            if (!response.ok) {
                throw new Error(
                    data.message || "Não foi possível carregar os detalhes do filme."
                );
            }

            if (requestId !== modalRequestId || activeModal !== modal) return;
            renderMovieDetails(modal, data);
        } catch (error) {
            if (requestId !== modalRequestId || activeModal !== modal) return;
            loading.textContent = error.message || "Não foi possível carregar as informações.";
            loading.classList.add("movie-modal-error");
        }
    }

})();
