from collections import Counter
from math import log, log1p, sqrt
import unicodedata

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


# ==========================================
# CONFIGURAÇÕES
# ==========================================

SYNOPSIS_WEIGHT = 0.5
GENRE_WEIGHT = 0.2
KEYWORD_WEIGHT = 0.3

RELEVANCE_WEIGHT = 0.75
DIVERSITY_WEIGHT = 0.25
COLLECTION_REDUNDANCY_WEIGHT = 0.35

WORD_TFIDF_WEIGHT = 0.75
CHAR_TFIDF_WEIGHT = 0.25

DIVERSITY_POOL_LIMIT = 120

QUALITY_WEIGHT = 0.20
QUALITY_REFERENCE_VOTES = 500

# Influência máxima das avaliações pessoais.
FEEDBACK_MAX_INFLUENCE = 0.06

# Quantidade aproximada de avaliações para atingir
# a influência máxima.
FEEDBACK_CONFIDENCE_REFERENCE = 10

PORTUGUESE_STOP_WORDS = [
    "a", "o", "as", "os", "um", "uma", "uns", "umas",
    "de", "do", "da", "dos", "das", "em", "no", "na",
    "nos", "nas", "por", "para", "com", "sem", "sobre",
    "que", "se", "ao", "aos", "e", "ou", "mas",
    "seu", "sua", "seus", "suas", "ele", "ela",
    "eles", "ser", "estar", "ter", "foi", "era",
    "são", "mais", "como", "quando", "onde",
    "depois", "antes", "entre", "durante", "até",
    "também", "muito", "pouco", "pela", "pelo",
    "pelas", "pelos", "num", "numa", "nuns", "numas",
    "este", "esta", "estes", "estas", "esse", "essa",
    "esses", "essas", "aquele", "aquela", "aqueles",
    "aquelas", "isso", "isto", "aquilo", "qual",
    "quais", "quem", "cujo", "cuja", "cujos", "cujas",
    "lhe", "lhes", "me", "te", "nos", "vos",
    "eu", "tu", "nós", "vós", "foram", "será",
    "serão", "sendo", "teria", "tinha", "tinham",
    "há", "havia", "ainda", "já", "agora", "então",
    "assim", "bem", "mal", "após", "sob", "contra",
    "todo", "toda", "todos", "todas"
]


# ==========================================
# NORMALIZAÇÃO
# ==========================================

def remove_accents(text):
    normalized = unicodedata.normalize("NFKD", text)

    return "".join(
        character
        for character in normalized
        if not unicodedata.combining(character)
    )


def normalize_term(term):
    if not isinstance(term, str):
        return ""

    return remove_accents(term.strip().casefold())


NORMALIZED_STOP_WORDS = [
    normalize_term(word)
    for word in PORTUGUESE_STOP_WORDS
]


def normalize_terms(terms):
    if not isinstance(terms, (list, tuple, set)):
        return set()

    return {
        normalized
        for term in terms
        if (normalized := normalize_term(term))
    }


def get_movie_id(movie):
    return movie.get("id")


def has_valid_overview(movie):
    overview = movie.get("overview")

    return (
        isinstance(overview, str)
        and bool(overview.strip())
    )


def get_overview_language(movie):
    language = movie.get("overview_language")

    return language if isinstance(language, str) else "pt-BR"


# ==========================================
# EXPERIÊNCIA ESCOLHIDA
# ==========================================

def get_selected_experience(experience):
    """Normaliza a resposta da pergunta 7."""

    if isinstance(experience, (list, tuple)):
        experience = next(
            (
                item
                for item in experience
                if isinstance(item, str)
            ),
            ""
        )

    if not isinstance(experience, str):
        return ""

    return normalize_term(experience)


def get_mmr_weights(experience):
    """Define o equilíbrio entre relevância e diversidade."""

    experience = get_selected_experience(experience)

    if "parecidos com os que ja gosto" in experience:
        return 0.90, 0.10, 0.20

    if "diferentes do meu costume" in experience:
        return 0.58, 0.42, 0.50

    if "criativas e surpreendentes" in experience:
        return 0.65, 0.35, 0.40

    if "aclamados pelo publico e pela critica" in experience:
        return 0.90, 0.10, 0.20

    if "mistura de varios estilos" in experience:
        return 0.72, 0.28, 0.35

    return (
        RELEVANCE_WEIGHT,
        DIVERSITY_WEIGHT,
        COLLECTION_REDUNDANCY_WEIGHT
    )


# ==========================================
# PERFIL DO USUÁRIO
# ==========================================

def build_user_profile(favorites, field):
    profile = Counter()

    for movie in favorites:
        profile.update(
            normalize_terms(movie.get(field, []))
        )

    return profile


def build_preference_profile(preferences, favorites=None):
    preferences = preferences or {}
    favorites = favorites or []

    genre_profile = Counter()
    keyword_profile = Counter()

    genre_profile.update(
        normalize_terms(preferences.get("genres", []))
    )

    keyword_profile.update(
        normalize_terms(preferences.get("themes", []))
    )

    genre_profile.update(
        build_user_profile(favorites, "genres")
    )

    keyword_profile.update(
        build_user_profile(favorites, "keywords")
    )

    return genre_profile, keyword_profile


# ==========================================
# PERFIL DE AVALIAÇÕES
# ==========================================

def build_feedback_profile(feedback):
    """Cria perfis separados para filmes curtidos e rejeitados."""

    positive_genres = Counter()
    negative_genres = Counter()

    positive_keywords = Counter()
    negative_keywords = Counter()

    valid_feedback = 0

    if not isinstance(feedback, list):
        feedback = []

    for item in feedback:
        if not isinstance(item, dict):
            continue

        vote = item.get("vote")

        if vote not in ("like", "dislike"):
            continue

        valid_feedback += 1

        genres = normalize_terms(
            item.get("genres", [])
        )

        keywords = normalize_terms(
            item.get("keywords", [])
        )

        if vote == "like":
            positive_genres.update(genres)
            positive_keywords.update(keywords)

        else:
            negative_genres.update(genres)
            negative_keywords.update(keywords)

    return {
        "positive_genres": positive_genres,
        "negative_genres": negative_genres,
        "positive_keywords": positive_keywords,
        "negative_keywords": negative_keywords,
        "total": valid_feedback
    }


def calculate_feedback_affinity(
    movie,
    feedback_profile,
    keyword_idf
):
    """Calcula afinidade com avaliações positivas e negativas."""

    if not feedback_profile or feedback_profile["total"] == 0:
        return 0.0

    positive_scores = []
    negative_scores = []

    # GÊNEROS
    positive_genre_score = cosine_similarity_terms(
        movie,
        feedback_profile["positive_genres"],
        "genres"
    )

    negative_genre_score = cosine_similarity_terms(
        movie,
        feedback_profile["negative_genres"],
        "genres"
    )

    if positive_genre_score is not None:
        positive_scores.append(
            (positive_genre_score, 0.45)
        )

    if negative_genre_score is not None:
        negative_scores.append(
            (negative_genre_score, 0.45)
        )

    # PALAVRAS-CHAVE
    positive_keyword_score = calculate_keyword_similarity(
        movie,
        feedback_profile["positive_keywords"],
        keyword_idf
    )

    negative_keyword_score = calculate_keyword_similarity(
        movie,
        feedback_profile["negative_keywords"],
        keyword_idf
    )

    if positive_keyword_score is not None:
        positive_scores.append(
            (positive_keyword_score, 0.55)
        )

    if negative_keyword_score is not None:
        negative_scores.append(
            (negative_keyword_score, 0.55)
        )

    positive_affinity = 0.0
    negative_affinity = 0.0

    if positive_scores:
        total_weight = sum(
            weight
            for _, weight in positive_scores
        )

        positive_affinity = sum(
            score * weight
            for score, weight in positive_scores
        ) / total_weight

    if negative_scores:
        total_weight = sum(
            weight
            for _, weight in negative_scores
        )

        negative_affinity = sum(
            score * weight
            for score, weight in negative_scores
        ) / total_weight

    return max(
        -1.0,
        min(
            1.0,
            positive_affinity - negative_affinity
        )
    )


def calculate_feedback_adjustment(
    movie,
    feedback_profile,
    keyword_idf
):
    """Aplica uma influência pequena e progressiva às notas."""

    total_feedback = feedback_profile.get("total", 0)

    if total_feedback <= 0:
        return 0.0

    affinity = calculate_feedback_affinity(
        movie,
        feedback_profile,
        keyword_idf
    )

    confidence = min(
        1.0,
        total_feedback / FEEDBACK_CONFIDENCE_REFERENCE
    )

    return (
        affinity
        * FEEDBACK_MAX_INFLUENCE
        * confidence
    )


# ==========================================
# PERFIL DE KEYWORDS
# ==========================================

def build_keyword_idf(all_movies):
    document_frequency = Counter()
    total_movies = len(all_movies)

    if not total_movies:
        return {}

    for movie in all_movies:
        document_frequency.update(
            normalize_terms(movie.get("keywords", []))
        )

    return {
        keyword: log(
            (1 + total_movies) / (1 + frequency)
        ) + 1
        for keyword, frequency in document_frequency.items()
    }


def calculate_keyword_similarity(
    movie,
    keyword_profile,
    keyword_idf
):
    movie_keywords = normalize_terms(
        movie.get("keywords", [])
    )

    if not movie_keywords or not keyword_profile:
        return None

    weighted_movie = {
        keyword: keyword_idf.get(keyword, 1)
        for keyword in movie_keywords
    }

    weighted_profile = {
        keyword: count * keyword_idf.get(keyword, 1)
        for keyword, count in keyword_profile.items()
    }

    numerator = sum(
        weighted_profile.get(keyword, 0)
        * weighted_movie.get(keyword, 0)
        for keyword in weighted_movie
    )

    movie_norm = sqrt(
        sum(value ** 2 for value in weighted_movie.values())
    )

    profile_norm = sqrt(
        sum(value ** 2 for value in weighted_profile.values())
    )

    denominator = movie_norm * profile_norm

    if denominator == 0:
        return None

    return numerator / denominator


# ==========================================
# AVALIAÇÃO E POPULARIDADE
# ==========================================

def calculate_quality_score(movie):
    """Considera a nota e a quantidade de votos do TMDB."""

    try:
        vote_average = float(movie.get("vote_average", 0))
        vote_count = int(movie.get("vote_count", 0))

    except (TypeError, ValueError):
        return None

    if not 0 < vote_average <= 10:
        return None

    if vote_count < 0:
        vote_count = 0

    confidence = min(
        1.0,
        log1p(vote_count) / log1p(QUALITY_REFERENCE_VOTES)
    )

    quality = vote_average / 10

    return quality * (0.65 + 0.35 * confidence)


# ==========================================
# TF-IDF
# ==========================================

def create_vectorizer(max_df=0.95):
    return TfidfVectorizer(
        strip_accents="unicode",
        lowercase=True,
        stop_words=NORMALIZED_STOP_WORDS,
        ngram_range=(1, 2),
        sublinear_tf=True,
        min_df=1,
        max_df=max_df
    )


def create_character_vectorizer():
    return TfidfVectorizer(
        analyzer="char_wb",
        strip_accents="unicode",
        lowercase=True,
        ngram_range=(3, 5),
        min_df=1,
        max_features=100000,
        sublinear_tf=True
    )


def build_text_matrix(texts):
    if not texts:
        return None

    matrices = []
    weights = []

    try:
        vectorizer = create_vectorizer()

        try:
            matrix = vectorizer.fit_transform(texts)

        except ValueError:
            vectorizer = create_vectorizer(max_df=1.0)
            matrix = vectorizer.fit_transform(texts)

        matrices.append(matrix)
        weights.append(WORD_TFIDF_WEIGHT)

    except ValueError:
        pass

    try:
        vectorizer = create_character_vectorizer()
        matrix = vectorizer.fit_transform(texts)

        matrices.append(matrix)
        weights.append(CHAR_TFIDF_WEIGHT)

    except ValueError:
        pass

    if not matrices:
        return None

    total = sum(weights)

    return (
        matrices,
        [weight / total for weight in weights]
    )


def build_text_similarity_matrix(texts):
    """Calcula similaridade entre documentos para a seleção MMR."""

    vector_data = build_text_matrix(texts)

    if vector_data is None:
        return None

    matrices, weights = vector_data
    combined = None

    for matrix, weight in zip(matrices, weights):
        similarity = cosine_similarity(matrix)

        if combined is None:
            combined = similarity * weight

        else:
            combined += similarity * weight

    return combined


def build_profile_similarity(profile_text, candidate_texts):
    """Compara um perfil textual com vários documentos."""

    if not profile_text or not candidate_texts:
        return []

    texts = [profile_text] + candidate_texts
    vector_data = build_text_matrix(texts)

    if vector_data is None:
        return [0.0] * len(candidate_texts)

    matrices, weights = vector_data
    combined = None

    for matrix, weight in zip(matrices, weights):
        similarity = cosine_similarity(
            matrix[0:1],
            matrix[1:]
        ).ravel()

        if combined is None:
            combined = similarity * weight

        else:
            combined += similarity * weight

    return combined.tolist()


# ==========================================
# SIMILARIDADE DAS SINOPSES FAVORITAS
# ==========================================

def build_synopsis_scores(favorites, all_movies):
    favorite_groups = {}

    for movie in favorites:
        if not has_valid_overview(movie):
            continue

        language = get_overview_language(movie)

        favorite_groups.setdefault(
            language,
            []
        ).append(movie)

    candidate_groups = {}

    for movie in all_movies:
        if not has_valid_overview(movie):
            continue

        language = get_overview_language(movie)

        if language in favorite_groups:
            candidate_groups.setdefault(
                language,
                []
            ).append(movie)

    scores = {}

    for language, language_favorites in favorite_groups.items():
        candidates = candidate_groups.get(language, [])

        if not candidates:
            continue

        favorite_texts = [
            movie["overview"]
            for movie in language_favorites
        ]

        candidate_texts = [
            movie["overview"]
            for movie in candidates
        ]

        documents = favorite_texts + candidate_texts
        vector_data = build_text_matrix(documents)

        if vector_data is None:
            continue

        matrices, weights = vector_data
        combined = None
        favorite_count = len(favorite_texts)

        for matrix, weight in zip(matrices, weights):
            similarity = cosine_similarity(
                matrix[favorite_count:],
                matrix[:favorite_count]
            )

            best_scores = similarity.max(axis=1).ravel()

            if combined is None:
                combined = best_scores * weight

            else:
                combined += best_scores * weight

        for candidate, score in zip(candidates, combined):
            scores[candidate["id"]] = float(score)

    return scores


# ==========================================
# TEXTO DO QUESTIONÁRIO
# ==========================================

def build_preference_text(preferences):
    if not isinstance(preferences, dict):
        return ""

    fields = (
        "genres",
        "mood",
        "pacing",
        "themes",
        "era",
        "runtime",
        "experience"
    )

    descriptions = []

    for field in fields:
        value = preferences.get(field)

        if isinstance(value, str):
            if value.strip():
                descriptions.append(value.strip())

        elif isinstance(value, (list, tuple, set)):
            descriptions.extend(
                item.strip()
                for item in value
                if isinstance(item, str) and item.strip()
            )

    return ". ".join(descriptions)


def build_preference_synopsis_scores(preferences, all_movies):
    profile_text = build_preference_text(preferences)

    if not profile_text:
        return {}

    candidates = [
        movie
        for movie in all_movies
        if (
            has_valid_overview(movie)
            and get_overview_language(movie).lower().startswith("pt")
        )
    ]

    scores = build_profile_similarity(
        profile_text,
        [movie["overview"] for movie in candidates]
    )

    return {
        movie["id"]: float(score)
        for movie, score in zip(candidates, scores)
    }


# ==========================================
# SIMILARIDADE POR GÊNEROS
# ==========================================

def cosine_similarity_terms(movie, user_profile, field):
    movie_terms = normalize_terms(movie.get(field, []))

    if not movie_terms or not user_profile:
        return None

    numerator = sum(
        user_profile[term]
        for term in movie_terms
    )

    movie_norm = sqrt(len(movie_terms))

    profile_norm = sqrt(
        sum(count ** 2 for count in user_profile.values())
    )

    denominator = movie_norm * profile_norm

    if denominator == 0:
        return None

    return numerator / denominator


def genre_overlap(movie_a, movie_b):
    genres_a = normalize_terms(movie_a.get("genres", []))
    genres_b = normalize_terms(movie_b.get("genres", []))

    if not genres_a or not genres_b:
        return 0

    union = genres_a | genres_b

    return len(genres_a & genres_b) / len(union)


def keyword_overlap(movie_a, movie_b):
    keywords_a = normalize_terms(movie_a.get("keywords", []))
    keywords_b = normalize_terms(movie_b.get("keywords", []))

    if not keywords_a or not keywords_b:
        return 0

    union = keywords_a | keywords_b

    return len(keywords_a & keywords_b) / len(union)


# ==========================================
# RECOMENDAÇÕES PELO QUESTIONÁRIO
# ==========================================

def recommend_from_preferences(
    preferences,
    all_movies,
    favorites=None,
    keyword_idf=None,
    feedback=None
):
    if not isinstance(preferences, dict) or not all_movies:
        return []

    favorites = favorites or []
    feedback = feedback or []

    genre_profile, keyword_profile = build_preference_profile(
        preferences,
        favorites
    )

    if keyword_idf is None:
        keyword_idf = build_keyword_idf(all_movies)

    preference_synopsis_scores = build_preference_synopsis_scores(
        preferences,
        all_movies
    )

    favorite_synopsis_scores = (
        build_synopsis_scores(favorites, all_movies)
        if favorites else {}
    )

    feedback_profile = build_feedback_profile(feedback)

    favorite_ids = {
        movie.get("id")
        for movie in favorites
    }

    experience = get_selected_experience(
        preferences.get("experience")
    )

    wants_acclaimed = (
        "aclamados pelo publico e pela critica"
        in experience
    )

    recommendations = []

    for movie in all_movies:
        movie_id = get_movie_id(movie)

        if movie_id is None or movie_id in favorite_ids:
            continue

        preference_score = preference_synopsis_scores.get(
            movie_id
        )

        favorite_score = favorite_synopsis_scores.get(
            movie_id
        )

        # Combina questionário e sinopses dos favoritos.
        synopsis_components = []

        if preference_score is not None:
            synopsis_components.append(
                (preference_score, 0.65)
            )

        if favorite_score is not None:
            synopsis_components.append(
                (favorite_score, 0.35)
            )

        synopsis_score = None

        if synopsis_components:
            total_weight = sum(
                weight
                for _, weight in synopsis_components
            )

            synopsis_score = sum(
                score * weight
                for score, weight in synopsis_components
            ) / total_weight

        genre_score = cosine_similarity_terms(
            movie,
            genre_profile,
            "genres"
        )

        keyword_score = calculate_keyword_similarity(
            movie,
            keyword_profile,
            keyword_idf
        )

        available_scores = []

        if synopsis_score is not None:
            available_scores.append(
                (synopsis_score, SYNOPSIS_WEIGHT)
            )

        if genre_score is not None:
            available_scores.append(
                (genre_score, GENRE_WEIGHT)
            )

        if keyword_score is not None:
            available_scores.append(
                (keyword_score, KEYWORD_WEIGHT)
            )

        if not available_scores:
            continue

        total_weight = sum(
            weight
            for _, weight in available_scores
        )

        score = sum(
            value * weight
            for value, weight in available_scores
        ) / total_weight

        if score <= 0:
            continue

        quality_score = None

        # A avaliação do TMDB só ganha peso adicional
        # quando o usuário escolhe filmes aclamados.
        if wants_acclaimed:
            quality_score = calculate_quality_score(movie)

            if quality_score is not None:
                score = (
                    score * (1 - QUALITY_WEIGHT)
                    + quality_score * QUALITY_WEIGHT
                )

        # Guarda a nota-base antes de aplicar o feedback pessoal.
        original_score = score

        feedback_adjustment = calculate_feedback_adjustment(
            movie,
            feedback_profile,
            keyword_idf
        )

        score = max(
            0.0,
            min(1.0, original_score + feedback_adjustment)
        )

        details = {
            "synopsis_score": synopsis_score,
            "genre_score": genre_score,
            "keyword_score": keyword_score,
            "quality_score": quality_score,
            "feedback_adjustment": feedback_adjustment,
            "related_score": None,
            "data_coverage": total_weight,
            "original_score": original_score,
            "recommendation_source": "questionnaire"
        }

        recommendations.append(
            (score, movie, details)
        )

    recommendations.sort(
        key=lambda item: item[0],
        reverse=True
    )

    return recommendations


# ==========================================
# SIMILARIDADE ENTRE CANDIDATOS
# ==========================================

def build_candidate_similarity(candidates):
    similarity_map = {
        movie["id"]: {}
        for movie in candidates
        if movie.get("id") is not None
    }

    language_groups = {}

    for movie in candidates:
        if not has_valid_overview(movie):
            continue

        language = get_overview_language(movie)

        language_groups.setdefault(
            language,
            []
        ).append(movie)

    for movies in language_groups.values():
        if len(movies) < 2:
            continue

        matrix = build_text_similarity_matrix([
            movie["overview"]
            for movie in movies
        ])

        if matrix is None:
            continue

        for i, movie_a in enumerate(movies):
            for j, movie_b in enumerate(movies):
                if i == j:
                    continue

                similarity_map[movie_a["id"]][
                    movie_b["id"]
                ] = float(matrix[i, j])

    return similarity_map


# ==========================================
# SELEÇÃO FINAL COM MMR
# ==========================================



def select_diverse_movies(
    recommendations,
    limit=10,
    experience=None
):
    if not recommendations or limit <= 0:
        return []

    recommendations = sorted(
        recommendations,
        key=lambda item: item[0],
        reverse=True
    )

    candidates = recommendations[:DIVERSITY_POOL_LIMIT]
    selected = []

    maximum_score = max(
        score
        for score, _, _ in candidates
    )

    if maximum_score <= 0:
        return []

    relevance_weight, diversity_weight, collection_weight = (
        get_mmr_weights(experience)
    )

    redundancy_weight_total = (
        SYNOPSIS_WEIGHT
        + GENRE_WEIGHT
        + KEYWORD_WEIGHT
        + collection_weight
    )

    candidate_similarity = build_candidate_similarity([
        movie
        for _, movie, _ in candidates
    ])

    # Normaliza os termos uma única vez por filme.
    candidate_terms = {}

    for _, movie, _ in candidates:
        movie_id = movie["id"]

        candidate_terms[movie_id] = {
            "genres": normalize_terms(
                movie.get("genres", [])
            ),
            "keywords": normalize_terms(
                movie.get("keywords", [])
            )
        }

    # Guarda somente comparações que realmente forem utilizadas.
    redundancy_cache = {}

    def get_pair_redundancy(movie_a, movie_b):
        id_a = movie_a["id"]
        id_b = movie_b["id"]

        pair_key = frozenset((id_a, id_b))

        cached = redundancy_cache.get(pair_key)

        if cached is not None:
            return cached

        terms_a = candidate_terms[id_a]
        terms_b = candidate_terms[id_b]

        genres_a = terms_a["genres"]
        genres_b = terms_b["genres"]

        keywords_a = terms_a["keywords"]
        keywords_b = terms_b["keywords"]

        # Similaridade de gêneros.
        genre_union = genres_a | genres_b

        genres_similarity = (
            len(genres_a & genres_b) / len(genre_union)
            if genres_a and genres_b and genre_union
            else 0.0
        )

        # Similaridade de palavras-chave.
        keyword_union = keywords_a | keywords_b

        keywords_similarity = (
            len(keywords_a & keywords_b) / len(keyword_union)
            if keywords_a and keywords_b and keyword_union
            else 0.0
        )

        # Similaridade de sinopses.
        synopsis_similarity = (
            candidate_similarity
            .get(id_a, {})
            .get(id_b, 0.0)
        )

        # Redundância de coleção.
        collection_a = movie_a.get("collection_id")
        collection_b = movie_b.get("collection_id")

        collection_similarity = (
            1.0
            if (
                collection_a is not None
                and collection_a == collection_b
            )
            else 0.0
        )

        redundancy = (
            synopsis_similarity * SYNOPSIS_WEIGHT
            + genres_similarity * GENRE_WEIGHT
            + keywords_similarity * KEYWORD_WEIGHT
            + collection_similarity * collection_weight
        ) / redundancy_weight_total

        redundancy_cache[pair_key] = redundancy

        return redundancy

    remaining = candidates.copy()

    while remaining and len(selected) < limit:
        best_item = None
        best_mmr_score = float("-inf")

        for score, movie, details in remaining:
            relevance = score / maximum_score

            maximum_redundancy = 0.0

            for _, selected_movie, _ in selected:
                redundancy = get_pair_redundancy(
                    movie,
                    selected_movie
                )

                maximum_redundancy = max(
                    maximum_redundancy,
                    redundancy
                )

            mmr_score = (
                relevance_weight * relevance
                - diversity_weight * maximum_redundancy
            )

            if mmr_score > best_mmr_score:
                updated_details = details.copy()

                updated_details["mmr_score"] = mmr_score
                updated_details["redundancy"] = maximum_redundancy

                best_item = (
                    score,
                    movie,
                    updated_details
                )

                best_mmr_score = mmr_score

        if best_item is None:
            break

        selected.append(best_item)

        selected_id = best_item[1]["id"]

        remaining = [
            item
            for item in remaining
            if item[1]["id"] != selected_id
        ]

    return selected
