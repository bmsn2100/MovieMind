import os
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta
from pathlib import Path
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

import json
import threading
import requests

from config import TMDB_ACCESS_TOKEN


# ==========================================
#              CONFIGURAÇÕES
# ==========================================

BASE_URL = "https://api.themoviedb.org/3"

MAX_WORKERS = 8
REQUEST_TIMEOUT = (5, 20)

OVERVIEW_LANGUAGES = ("en-US", "es-ES", "fr-FR")

HEADERS = {"accept": "application/json"}

if TMDB_ACCESS_TOKEN:
    HEADERS["Authorization"] = f"Bearer {TMDB_ACCESS_TOKEN}"

THREAD_LOCAL = threading.local()


def get_session():
    if not hasattr(THREAD_LOCAL, "session"):
        session = requests.Session()

        retry_strategy = Retry(
            total=3,
            connect=3,
            read=3,
            status=3,
            backoff_factor=0.4,
            status_forcelist=(429, 500, 502, 503, 504),
            allowed_methods=frozenset(["GET"]),
            respect_retry_after_header=True
        )

        adapter = HTTPAdapter(
            max_retries=retry_strategy,
            pool_connections=MAX_WORKERS,
            pool_maxsize=MAX_WORKERS
        )

        session.mount("https://", adapter)
        session.mount("http://", adapter)
        session.headers.update(HEADERS)
        THREAD_LOCAL.session = session

    return THREAD_LOCAL.session


# ==========================================
#             REQUISIÇÕES
# ==========================================

def request_json(url, params=None):
    if not TMDB_ACCESS_TOKEN:
        return None

    try:
        response = get_session().get(
            url,
            params=params,
            timeout=REQUEST_TIMEOUT
        )
        response.raise_for_status()
        data = response.json()
        return data if isinstance(data, dict) else None

    except (requests.RequestException, ValueError):
        return None


# ==========================================
#               GÊNEROS
# ==========================================

GENRE_MAP = None
GENRE_LOCK = threading.Lock()


def get_genres():
    global GENRE_MAP

    with GENRE_LOCK:
        if GENRE_MAP is not None:
            return GENRE_MAP

        data = request_json(
            f"{BASE_URL}/genre/movie/list",
            params={"language": "pt-BR"}
        )

        if not data or not isinstance(data.get("genres"), list):
            return {}

        GENRE_MAP = {
            genre["id"]: genre["name"]
            for genre in data["genres"]
            if isinstance(genre, dict)
            and isinstance(genre.get("id"), int)
            and isinstance(genre.get("name"), str)
        }

        return GENRE_MAP


# ==========================================
#             CACHE PERSISTENTE
# ==========================================

CACHE_FILE = Path(__file__).with_name("keywords_cache.json")
COLLECTIONS_CACHE_FILE = Path(__file__).with_name("collections_cache.json")
OVERVIEWS_CACHE_FILE = Path(__file__).with_name("overviews_cache.json")

KEYWORDS_CACHE = {}
COLLECTIONS_CACHE = {}
OVERVIEWS_CACHE = {}

CACHE_LOCK = threading.Lock()


def load_cache(file_path, cache_type):
    if not file_path.exists():
        return {}

    try:
        with open(file_path, "r", encoding="utf-8") as file:
            data = json.load(file)

        if not isinstance(data, dict):
            return {}

        cache = {}

        for movie_id, value in data.items():
            try:
                movie_id = int(movie_id)
            except (TypeError, ValueError):
                continue

            if cache_type == "keywords":
                if (
                    isinstance(value, list)
                    and all(isinstance(item, str) for item in value)
                ):
                    cache[movie_id] = value

            elif cache_type == "collections":
                if value is None or (
                    isinstance(value, int)
                    and not isinstance(value, bool)
                ):
                    cache[movie_id] = value

            elif cache_type == "overviews":
                if (
                    isinstance(value, dict)
                    and isinstance(value.get("overview"), str)
                    and isinstance(value.get("language"), str)
                ):
                    cache[movie_id] = value

        return cache

    except (json.JSONDecodeError, OSError, ValueError):
        return {}


def save_cache(file_path, cache):
    with CACHE_LOCK:
        cache_snapshot = cache.copy()

    temporary_path = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=file_path.parent,
            prefix=f".{file_path.name}.",
            suffix=".tmp",
            delete=False
        ) as file:
            temporary_path = Path(file.name)

            json.dump(
                cache_snapshot,
                file,
                ensure_ascii=False,
                indent=4
            )

        os.replace(temporary_path, file_path)

    except (OSError, TypeError, ValueError):
        if temporary_path and temporary_path.exists():
            try:
                temporary_path.unlink()
            except OSError:
                pass

def load_keywords_cache():
    global KEYWORDS_CACHE
    KEYWORDS_CACHE = load_cache(CACHE_FILE, "keywords")


def save_keywords_cache():
    save_cache(CACHE_FILE, KEYWORDS_CACHE)


def load_collections_cache():
    global COLLECTIONS_CACHE
    COLLECTIONS_CACHE = load_cache(
        COLLECTIONS_CACHE_FILE,
        "collections"
    )


def save_collections_cache():
    save_cache(COLLECTIONS_CACHE_FILE, COLLECTIONS_CACHE)


def load_overviews_cache():
    global OVERVIEWS_CACHE
    OVERVIEWS_CACHE = load_cache(
        OVERVIEWS_CACHE_FILE,
        "overviews"
    )


def save_overviews_cache():
    save_cache(OVERVIEWS_CACHE_FILE, OVERVIEWS_CACHE)


# ==========================================
#             CATÁLOGO DE FILMES
# ==========================================

def get_movies(endpoint, extra_params=None, page=1):
    if endpoint == "/movie/popular":
        filters = {"sort_by": "popularity.desc"}
    elif endpoint == "/movie/top_rated":
        filters = {
            "sort_by": "vote_average.desc",
            "vote_count.gte": 50
        }
    else:
        filters = {}

    if extra_params:
        filters.update(extra_params)

    genre_map = get_genres()
    if not genre_map:
        return [], 1

    params = {
        "language": "pt-BR",
        "region": "BR",
        "with_release_type": "2|3",
        "release_date.lte": date.today().isoformat(),
        "include_adult": False,
        "page": page
    }
    params.update(filters)

    data = request_json(
        f"{BASE_URL}/discover/movie",
        params=params
    )

    if not data:
        return [], 1

    results = data.get("results", [])
    if not isinstance(results, list):
        return [], 1

    total_pages = data.get("total_pages", 1)
    if not isinstance(total_pages, int):
        total_pages = 1
    total_pages = min(total_pages, 500)

    movies = []

    for movie in results:
        if not isinstance(movie, dict):
            continue

        movie["genres"] = [
            genre_map[genre_id]
            for genre_id in movie.get("genre_ids", [])
            if genre_id in genre_map
        ]

        movie["overview_language"] = "pt-BR"
        movies.append(movie)

    return movies, total_pages


def get_popular_movies(page=1):
    return get_movies("/movie/popular", page=page)


def get_top_rated_movies(page=1):
    return get_movies("/movie/top_rated", page=page)


def get_recent_movies(page=1):
    today = date.today()
    start_date = today - timedelta(days=365)

    params = {
        "sort_by": "release_date.desc",
        "release_date.gte": start_date.isoformat(),
        "release_date.lte": today.isoformat(),
        "vote_count.gte": 50
    }

    return get_movies("/discover/movie", params, page)


# ==========================================
#           COLETA DIVERSIFICADA
# ==========================================

def fetch_catalog_task(task):
    endpoint, params, page = task

    try:
        return get_movies(
            endpoint,
            extra_params=params,
            page=page
        )
    except Exception:
        return [], 1


def get_diverse_catalog(pages_per_source=10, pages_per_genre=5):
    genre_map = get_genres()
    if not genre_map:
        return []

    tasks = []

    for page in range(1, pages_per_source + 1):
        tasks.append(("/movie/popular", None, page))
        tasks.append(("/movie/top_rated", None, page))

    today = date.today()
    start_date = today - timedelta(days=365)

    recent_params = {
        "sort_by": "release_date.desc",
        "release_date.gte": start_date.isoformat(),
        "release_date.lte": today.isoformat(),
        "vote_count.gte": 50
    }

    for page in range(1, pages_per_source + 1):
        tasks.append(("/discover/movie", recent_params, page))

    for genre_id in genre_map:
        genre_params = {
            "with_genres": genre_id,
            "sort_by": "popularity.desc",
            "vote_count.gte": 10
        }

        for page in range(1, pages_per_genre + 1):
            tasks.append(("/discover/movie", genre_params, page))

    all_movies = []

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = [
            executor.submit(fetch_catalog_task, task)
            for task in tasks
        ]

        for future in as_completed(futures):
            try:
                movies, _ = future.result()
                all_movies.extend(movies)
            except Exception:
                continue

    unique_movies = {}

    for movie in all_movies:
        movie_id = movie.get("id")
        if movie_id is not None and movie_id not in unique_movies:
            unique_movies[movie_id] = movie

    return list(unique_movies.values())


# ==========================================
#          COMPLEMENTO DE SINOPSES
# ==========================================

def get_portuguese_overview(movie_id):
    """
    Procura uma sinopse em português nas traduções do TMDB.

    Retorna:
        (sinopse, True) quando encontra uma tradução;
        (None, True) quando consultou e não encontrou;
        (None, False) quando a consulta falhou.
    """

    data = request_json(
        f"{BASE_URL}/movie/{movie_id}/translations"
    )

    if not data:
        return None, False

    translations = data.get("translations", [])

    if not isinstance(translations, list):
        return None, False

    portuguese_options = []

    for translation in translations:
        if not isinstance(translation, dict):
            continue

        language_code = translation.get("iso_639_1", "").lower()
        country_code = translation.get("iso_3166_1", "").upper()

        if language_code != "pt":
            continue

        translation_data = translation.get("data", {})

        if not isinstance(translation_data, dict):
            continue

        overview = translation_data.get("overview")

        if isinstance(overview, str) and overview.strip():
            priority = 0 if country_code == "BR" else 1
            portuguese_options.append((priority, overview.strip()))

    if not portuguese_options:
        return None, True

    portuguese_options.sort(key=lambda item: item[0])

    return portuguese_options[0][1], True


def get_movie_overview(movie_id, languages=None):
    """
    Busca sinopse em português primeiro.
    Se não encontrar, utiliza os idiomas alternativos.
    """

    languages = languages or OVERVIEW_LANGUAGES

    with CACHE_LOCK:
        cached = OVERVIEWS_CACHE.get(movie_id)

    if cached and cached.get("language") == "pt-BR":
        return cached["overview"], "pt-BR"

    if cached and cached.get("translation_checked", False):
        return cached["overview"], cached["language"]

    # 1. Procura uma tradução oficial em português.
    portuguese_overview, translation_check_succeeded = (
        get_portuguese_overview(movie_id)
    )

    if portuguese_overview:
        result = {
            "overview": portuguese_overview,
            "language": "pt-BR",
            "translation_checked": True
        }

        with CACHE_LOCK:
            OVERVIEWS_CACHE[movie_id] = result

        return result["overview"], result["language"]

    # 2. Se a consulta funcionou, registra que não havia tradução.
    # Se falhou, deixa translation_checked=False para tentar novamente.
    if cached:
        updated_cache = cached.copy()
        updated_cache["translation_checked"] = (
            translation_check_succeeded
        )

        with CACHE_LOCK:
            OVERVIEWS_CACHE[movie_id] = updated_cache

        return updated_cache["overview"], updated_cache["language"]

    # 3. Procura sinopses em outros idiomas.
    for language in languages:
        data = request_json(
            f"{BASE_URL}/movie/{movie_id}",
            params={"language": language}
        )

        if not data:
            continue

        overview = data.get("overview")

        if isinstance(overview, str) and overview.strip():
            result = {
                "overview": overview.strip(),
                "language": language,
                "translation_checked": translation_check_succeeded
            }

            with CACHE_LOCK:
                OVERVIEWS_CACHE[movie_id] = result

            return result["overview"], result["language"]

    return None, None


def add_movie_overviews(movies, languages=None):
    """
    Preenche sinopses ausentes, priorizando traduções em português.
    """

    if not movies:
        return

    ids_to_fetch = set()

    with CACHE_LOCK:
        for movie in movies:
            movie_id = movie.get("id")
            overview = movie.get("overview")

            if not isinstance(movie_id, int):
                continue

            if isinstance(overview, str) and overview.strip():
                movie.setdefault("overview_language", "pt-BR")
                continue

            cached = OVERVIEWS_CACHE.get(movie_id)

            if (
                not cached
                or not cached.get("translation_checked", False)
            ):
                ids_to_fetch.add(movie_id)

    if ids_to_fetch:
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = [
                executor.submit(
                    get_movie_overview,
                    movie_id,
                    languages
                )
                for movie_id in ids_to_fetch
            ]

            for future in as_completed(futures):
                try:
                    future.result()
                except Exception:
                    continue

        save_overviews_cache()

    with CACHE_LOCK:
        for movie in movies:
            movie_id = movie.get("id")
            cached = OVERVIEWS_CACHE.get(movie_id)

            if cached and not (
                isinstance(movie.get("overview"), str)
                and movie["overview"].strip()
            ):
                movie["overview"] = cached["overview"]
                movie["overview_language"] = cached["language"]


# ==========================================
#             PALAVRAS-CHAVE
# ==========================================

def get_movie_keywords(movie_id):
    with CACHE_LOCK:
        if movie_id in KEYWORDS_CACHE:
            return KEYWORDS_CACHE[movie_id]

    data = request_json(
        f"{BASE_URL}/movie/{movie_id}/keywords"
    )

    if not data:
        return None

    keywords_data = data.get("keywords")
    if not isinstance(keywords_data, list):
        return None

    keywords = [
        keyword["name"]
        for keyword in keywords_data
        if isinstance(keyword, dict)
        and isinstance(keyword.get("name"), str)
    ]

    with CACHE_LOCK:
        KEYWORDS_CACHE[movie_id] = keywords

    return keywords


def add_movie_keywords(movies):
    movie_ids = {
        movie["id"]
        for movie in movies
        if isinstance(movie.get("id"), int)
    }

    with CACHE_LOCK:
        ids_to_fetch = [
            movie_id
            for movie_id in movie_ids
            if movie_id not in KEYWORDS_CACHE
        ]

    if ids_to_fetch:
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = [
                executor.submit(get_movie_keywords, movie_id)
                for movie_id in ids_to_fetch
            ]

            for future in as_completed(futures):
                try:
                    future.result()
                except Exception:
                    continue

        save_keywords_cache()

    with CACHE_LOCK:
        for movie in movies:
            movie_id = movie.get("id")
            movie["keywords"] = KEYWORDS_CACHE.get(movie_id, [])


# ==========================================
#                 COLEÇÕES
# ==========================================

def get_movie_collection(movie_id):
    with CACHE_LOCK:
        if movie_id in COLLECTIONS_CACHE:
            return COLLECTIONS_CACHE[movie_id]

    data = request_json(
        f"{BASE_URL}/movie/{movie_id}",
        params={"language": "pt-BR"}
    )

    if not data:
        return None

    collection = data.get("belongs_to_collection")
    collection_id = None

    if isinstance(collection, dict):
        collection_id = collection.get("id")
        if not isinstance(collection_id, int):
            collection_id = None

    with CACHE_LOCK:
        COLLECTIONS_CACHE[movie_id] = collection_id

    return collection_id


def add_movie_collections(movies):
    movie_ids = {
        movie["id"]
        for movie in movies
        if isinstance(movie.get("id"), int)
    }

    with CACHE_LOCK:
        ids_to_fetch = [
            movie_id
            for movie_id in movie_ids
            if movie_id not in COLLECTIONS_CACHE
        ]

    if ids_to_fetch:
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = [
                executor.submit(get_movie_collection, movie_id)
                for movie_id in ids_to_fetch
            ]

            for future in as_completed(futures):
                try:
                    future.result()
                except Exception:
                    continue

        save_collections_cache()

    with CACHE_LOCK:
        for movie in movies:
            movie_id = movie.get("id")
            movie["collection_id"] = COLLECTIONS_CACHE.get(movie_id)


# ==========================================
#              PESQUISA DE FILMES
# ==========================================

def search_movies(query):
    if not isinstance(query, str) or not query.strip():
        return []

    data = request_json(
        f"{BASE_URL}/search/movie",
        params={
            "query": query.strip(),
            "language": "pt-BR",
            "page": 1,
            "include_adult": False
        }
    )

    if not data:
        return []

    results = data.get("results", [])
    if not isinstance(results, list):
        return []

    genre_map = get_genres()
    if not genre_map:
        return []

    today = date.today().isoformat()
    released_movies = []

    for movie in results:
        if not isinstance(movie, dict):
            continue

        release_date = movie.get("release_date", "")
        if not release_date or release_date > today:
            continue

        movie["genres"] = [
            genre_map[genre_id]
            for genre_id in movie.get("genre_ids", [])
            if genre_id in genre_map
        ]
        movie["overview_language"] = "pt-BR"
        released_movies.append(movie)

    return released_movies


# ==========================================
#             CARREGA OS CACHES
# ==========================================

load_keywords_cache()
load_collections_cache()
load_overviews_cache()
