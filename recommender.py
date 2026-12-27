from collections import Counter
from math import log, sqrt
import unicodedata

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity as sklearn_cosine_similarity


# ==========================================
#              CONFIGURAÇÕES
# ==========================================

SYNOPSIS_WEIGHT = 0.5
GENRE_WEIGHT = 0.2
KEYWORD_WEIGHT = 0.3

# Reservado para uma futura implementação de filmes relacionados.
RELATED_WEIGHT = 0.2

RELEVANCE_WEIGHT = 0.75
DIVERSITY_WEIGHT = 0.25
COLLECTION_REDUNDANCY_WEIGHT = 0.35

WORD_TFIDF_WEIGHT = 0.75
CHAR_TFIDF_WEIGHT = 0.25

CORE_WEIGHTS = {
    "synopsis": SYNOPSIS_WEIGHT,
    "genre": GENRE_WEIGHT,
    "keyword": KEYWORD_WEIGHT
}
CORE_WEIGHT_TOTAL = sum(CORE_WEIGHTS.values())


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
#              NORMALIZAÇÃO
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


# ==========================================
#            PERFIL DO USUÁRIO
# ==========================================

def build_user_profile(favorites, field):
    profile = Counter()

    for movie in favorites:
        terms = normalize_terms(movie.get(field, []))
        profile.update(terms)

    return profile


# ==========================================
#          PERFIL DE KEYWORDS
# ==========================================

def build_keyword_idf(all_movies):
    document_frequency = Counter()
    total_movies = len(all_movies)

    if total_movies == 0:
        return {}

    for movie in all_movies:
        keywords = normalize_terms(movie.get("keywords", []))
        document_frequency.update(keywords)

    return {
        keyword: log(
            (1 + total_movies) / (1 + frequency)
        ) + 1
        for keyword, frequency in document_frequency.items()
    }


def calculate_keyword_similarity(movie, keyword_profile, keyword_idf):
    movie_keywords = normalize_terms(movie.get("keywords", []))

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
#         VETORES DE SIMILARIDADE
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
        word_vectorizer = create_vectorizer()

        try:
            word_matrix = word_vectorizer.fit_transform(texts)
        except ValueError:
            word_vectorizer = create_vectorizer(max_df=1.0)
            word_matrix = word_vectorizer.fit_transform(texts)

        matrices.append(word_matrix)
        weights.append(WORD_TFIDF_WEIGHT)

    except ValueError:
        pass

    try:
        char_vectorizer = create_character_vectorizer()
        char_matrix = char_vectorizer.fit_transform(texts)

        matrices.append(char_matrix)
        weights.append(CHAR_TFIDF_WEIGHT)

    except ValueError:
        pass

    if not matrices:
        return None

    total_weight = sum(weights)
    normalized_weights = [
        weight / total_weight
        for weight in weights
    ]

    return matrices, normalized_weights


def build_text_similarity_matrix(texts):
    vector_data = build_text_matrix(texts)
    if vector_data is None:
        return None

    matrices, weights = vector_data
    combined = None

    for matrix, weight in zip(matrices, weights):
        similarity = sklearn_cosine_similarity(matrix)

        if combined is None:
            combined = similarity * weight
        else:
            combined += similarity * weight

    return combined


# ==========================================
#         SIMILARIDADE DAS SINOPSES
# ==========================================

def get_overview_language(movie):
    language = movie.get("overview_language")
    return language if isinstance(language, str) else "pt-BR"

def has_valid_overview(movie):
    overview = movie.get("overview")

    return (
        isinstance(overview, str)
        and bool(overview.strip())
    )


def build_synopsis_scores(favorites, all_movies):

    favorite_groups = {}

    for movie in favorites:
        if not has_valid_overview(movie):
            continue

        language = get_overview_language(movie)

        favorite_groups.setdefault(language, []).append(movie)

    candidate_groups = {}

    for movie in all_movies:
        if not has_valid_overview(movie):
            continue

        language = get_overview_language(movie)

        if language in favorite_groups:
            candidate_groups.setdefault(language, []).append(movie)

    scores = {}

    for language, language_favorites in favorite_groups.items():

        language_candidates = candidate_groups.get(language, [])

        if not language_candidates:
            continue

        documents = (
            language_favorites
            + language_candidates
        )

        texts = [
            movie["overview"]
            for movie in documents
        ]

        similarity_matrix = build_text_similarity_matrix(texts)

        if similarity_matrix is None:
            continue

        favorite_count = len(language_favorites)

        for candidate_index, candidate in enumerate(language_candidates):

            candidate_position = favorite_count + candidate_index

            similarities = similarity_matrix[
                candidate_position,
                :favorite_count
            ]

            if len(similarities) == 0:
                continue

            scores[candidate["id"]] = float(
                similarities.max()
            )

    return scores




def get_synopsis_coverage(favorites, candidates, synopsis_scores=None):

    if synopsis_scores is None:
        synopsis_scores = build_synopsis_scores(
            favorites,
            candidates
        )

    favorite_languages = {
        get_overview_language(movie)
        for movie in favorites
        if has_valid_overview(movie)
    }

    total = len(candidates)
    with_overview = 0
    compatible = 0
    portuguese = 0

    for movie in candidates:

        if not has_valid_overview(movie):
            continue

        with_overview += 1

        language = get_overview_language(movie)

        if language.lower().startswith("pt"):
            portuguese += 1

        if language in favorite_languages:
            compatible += 1

    used = sum(
        1
        for movie in candidates
        if movie.get("id") in synopsis_scores
    )

    return {
        "total_candidates": total,
        "with_overview": with_overview,
        "without_overview": total - with_overview,
        "portuguese_overviews": portuguese,
        "language_compatible": compatible,
        "used_in_scoring": used,
        "favorite_languages": sorted(favorite_languages)
    }


# ==========================================
#          SIMILARIDADE POR COSSENO
# ==========================================

def cosine_similarity(movie, user_profile, field):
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


# ==========================================
#          SIMILARIDADE ENTRE GÊNEROS
# ==========================================

def genre_overlap(movie_a, movie_b):
    genres_a = normalize_terms(movie_a.get("genres", []))
    genres_b = normalize_terms(movie_b.get("genres", []))

    if not genres_a or not genres_b:
        return 0

    intersection = genres_a & genres_b
    union = genres_a | genres_b

    return len(intersection) / len(union)


# ==========================================
#       SIMILARIDADE ENTRE KEYWORDS
# ==========================================

def keyword_overlap(movie_a, movie_b):
    keywords_a = normalize_terms(movie_a.get("keywords", []))
    keywords_b = normalize_terms(movie_b.get("keywords", []))

    if not keywords_a or not keywords_b:
        return 0

    intersection = keywords_a & keywords_b
    union = keywords_a | keywords_b

    return len(intersection) / len(union)


# ==========================================
#      SIMILARIDADE ENTRE CANDIDATOS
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

        language_groups.setdefault(language, []).append(movie)

    for language, movies in language_groups.items():

        if len(movies) < 2:
            continue

        texts = [
            movie["overview"]
            for movie in movies
        ]

        similarity_matrix = build_text_similarity_matrix(texts)

        if similarity_matrix is None:
            continue

        for i, movie_a in enumerate(movies):

            id_a = movie_a["id"]

            for j, movie_b in enumerate(movies):

                if i == j:
                    continue

                id_b = movie_b["id"]

                similarity_map[id_a][id_b] = float(
                    similarity_matrix[i, j]
                )

    return similarity_map

# ==========================================
#            PRÉ-SELEÇÃO
# ==========================================

def preselect_candidates(
    favorites,
    all_movies,
    limit=600,
    synopsis_scores=None,
    keyword_idf=None
):
    if not favorites or not all_movies or limit <= 0:
        return []

    if synopsis_scores is None:
        synopsis_scores = build_synopsis_scores(
            favorites,
            all_movies
        )

    if keyword_idf is None:
        keyword_idf = build_keyword_idf(all_movies)

    genre_profile = build_user_profile(favorites, "genres")
    keyword_profile = build_user_profile(favorites, "keywords")

    favorite_ids = {
        movie.get("id")
        for movie in favorites
    }

    candidates = []

    for movie in all_movies:
        if movie.get("id") in favorite_ids:
            continue

        synopsis_score = synopsis_scores.get(movie.get("id"))
        genre_score = cosine_similarity(
            movie, genre_profile, "genres"
        )
        keyword_score = calculate_keyword_similarity(
            movie, keyword_profile, keyword_idf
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

        # A pré-seleção exige pelo menos dois sinais disponíveis.
        if len(available_scores) < 2:
            continue

        # Não reescalamos a pontuação quando faltam dados.
        # Assim, um único critério não vira artificialmente 100%.
        preliminary_score = sum(
            score * weight
            for score, weight in available_scores
        )

        if preliminary_score > 0:
            candidates.append((preliminary_score, movie))

    candidates.sort(
        key=lambda item: item[0],
        reverse=True
    )

    return [
        movie
        for _, movie in candidates[:limit]
    ]


# ==========================================
#          CÁLCULO DAS RECOMENDAÇÕES
# ==========================================

def recommend_movies(
    favorites,
    all_movies,
    synopsis_scores=None,
    related_scores=None,
    keyword_idf=None
):
    if not favorites or not all_movies:
        return []

    if synopsis_scores is None:
        synopsis_scores = build_synopsis_scores(
            favorites,
            all_movies
        )

    related_scores = related_scores or {}

    if keyword_idf is None:
        keyword_idf = build_keyword_idf(all_movies)

    genre_profile = build_user_profile(favorites, "genres")
    keyword_profile = build_user_profile(favorites, "keywords")

    favorite_ids = {
        movie.get("id")
        for movie in favorites
    }

    recommendations = []

    for movie in all_movies:
        if movie.get("id") in favorite_ids:
            continue

        synopsis_score = synopsis_scores.get(movie.get("id"))
        genre_score = cosine_similarity(
            movie, genre_profile, "genres"
        )
        keyword_score = calculate_keyword_similarity(
            movie, keyword_profile, keyword_idf
        )
        related_score = related_scores.get(movie.get("id"))

        available_scores = []

        if synopsis_score is not None:
            available_scores.append(
                (synopsis_score, SYNOPSIS_WEIGHT, "synopsis")
            )
        if genre_score is not None:
            available_scores.append(
                (genre_score, GENRE_WEIGHT, "genre")
            )
        if keyword_score is not None:
            available_scores.append(
                (keyword_score, KEYWORD_WEIGHT, "keyword")
            )

        # Relacionados só entram quando houver uma implementação real.
        if related_score is not None:
            available_scores.append(
                (related_score, RELATED_WEIGHT, "related")
            )

        if len(available_scores) < 2:
            continue

        score = sum(
            value * weight
            for value, weight, _ in available_scores
        )

        if score <= 0:
            continue

        details = {
            "synopsis_score": synopsis_score,
            "genre_score": genre_score,
            "keyword_score": keyword_score,
            "related_score": related_score,
            "synopsis_contribution": (
                synopsis_score * SYNOPSIS_WEIGHT
                if synopsis_score is not None else None
            ),
            "genre_contribution": (
                genre_score * GENRE_WEIGHT
                if genre_score is not None else None
            ),
            "keyword_contribution": (
                keyword_score * KEYWORD_WEIGHT
                if keyword_score is not None else None
            ),
            "related_contribution": (
                related_score * RELATED_WEIGHT
                if related_score is not None else None
            ),
            "data_coverage": sum(
                weight
                for _, weight, criterion in available_scores
                if criterion != "related"
            ),
            "original_score": score
        }

        recommendations.append((score, movie, details))

    recommendations.sort(
        key=lambda item: item[0],
        reverse=True
    )

    return recommendations


# ==========================================
#           SELEÇÃO FINAL COM MMR
# ==========================================

def select_diverse_movies(recommendations, limit=10):
    if not recommendations or limit <= 0:
        return []

    selected = []
    remaining = recommendations.copy()

    maximum_score = max(
        score
        for score, _, _ in recommendations
    )

    if maximum_score <= 0:
        return []

    candidate_similarity = build_candidate_similarity(
        [movie for _, movie, _ in recommendations]
    )

    redundancy_weight_total = (
        SYNOPSIS_WEIGHT
        + GENRE_WEIGHT
        + KEYWORD_WEIGHT
        + COLLECTION_REDUNDANCY_WEIGHT
    )

    if redundancy_weight_total <= 0:
        return recommendations[:limit]

    while remaining and len(selected) < limit:
        best_item = None
        best_mmr_score = float("-inf")

        for score, movie, details in remaining:
            relevance = score / maximum_score
            maximum_redundancy = 0

            for _, selected_movie, _ in selected:
                synopsis_similarity = (
                    candidate_similarity
                    .get(movie["id"], {})
                    .get(selected_movie["id"], 0)
                )

                genres_similarity = genre_overlap(
                    movie, selected_movie
                )
                keywords_similarity = keyword_overlap(
                    movie, selected_movie
                )

                collection_similarity = (
                    1
                    if movie.get("collection_id") is not None
                    and movie.get("collection_id")
                    == selected_movie.get("collection_id")
                    else 0
                )

                redundancy = (
                    synopsis_similarity * SYNOPSIS_WEIGHT
                    + genres_similarity * GENRE_WEIGHT
                    + keywords_similarity * KEYWORD_WEIGHT
                    + collection_similarity
                    * COLLECTION_REDUNDANCY_WEIGHT
                ) / redundancy_weight_total

                maximum_redundancy = max(
                    maximum_redundancy,
                    redundancy
                )

            mmr_score = (
                RELEVANCE_WEIGHT * relevance
                - DIVERSITY_WEIGHT * maximum_redundancy
            )

            if mmr_score > best_mmr_score:
                best_mmr_score = mmr_score

                updated_details = details.copy()
                updated_details["mmr_score"] = mmr_score
                updated_details["redundancy"] = maximum_redundancy

                best_item = (
                    score,
                    movie,
                    updated_details
                )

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
