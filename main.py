
from movies import (
    get_diverse_catalog,
    add_movie_keywords,
    add_movie_overviews,
    add_movie_collections
)

from recommender import (
    recommend_movies,
    build_synopsis_scores,
    build_keyword_idf,
    preselect_candidates,
    select_diverse_movies
)

from selection import (
    show_menu,
    add_favorite,
    remove_favorite,
    show_favorites,
    explore_catalog
)


# ==========================================
#              CONFIGURAÇÕES
# ==========================================

PAGES_PER_SOURCE = 15
PAGES_PER_GENRE = 8

PRESELECTION_LIMIT = 600
MMR_POOL_SIZE = 40
RECOMMENDATION_LIMIT = 10


# ==========================================
#          EXIBIÇÃO DOS RESULTADOS
# ==========================================

def show_recommendations(recommendations):
    print("\n" + "=" * 55)
    print("          SUAS RECOMENDAÇÕES".center(55))
    print("=" * 55)

    if not recommendations:
        print("\nNenhuma recomendação encontrada.")
        return

    for index, (score, movie, details) in enumerate(
        recommendations,
        start=1
    ):
        movie_title = movie.get("title", "Título desconhecido")
        release_date = movie.get("release_date", "")
        year = release_date[:4] if release_date else "Ano desconhecido"

        genres = ", ".join(movie.get("genres", [])) or "Não informado"

        print(f"\n{index}. {movie_title} ({year})")
        print(f"   Compatibilidade: {score * 100:.1f}%")
        print(f"   Gêneros: {genres}")


# ==========================================
#       GERAÇÃO DAS RECOMENDAÇÕES
# ==========================================

def generate_recommendations(favorites):
    if not favorites:
        print("\nAdicione pelo menos um filme aos favoritos.")
        return

    print("\nEstamos analisando suas preferências...")

    all_movies = get_diverse_catalog(
        pages_per_source=PAGES_PER_SOURCE,
        pages_per_genre=PAGES_PER_GENRE
    )

    if not all_movies:
        print("\nNão foi possível carregar o catálogo.")
        return

    # Coleta de palavras-chave.
    add_movie_keywords(all_movies + favorites)

    keyword_idf = build_keyword_idf(all_movies)

    # Primeira comparação de sinopses.
    initial_synopsis_scores = build_synopsis_scores(
        favorites,
        all_movies
    )

    candidates = preselect_candidates(
        favorites,
        all_movies,
        limit=PRESELECTION_LIMIT,
        synopsis_scores=initial_synopsis_scores,
        keyword_idf=keyword_idf
    )

    if not candidates:
        print("\nNão encontramos filmes compatíveis.")
        return

    # Complementa as sinopses dos favoritos e candidatos.
    add_movie_overviews(favorites + candidates)

    # Recalcula a similaridade após a coleta.
    synopsis_scores = build_synopsis_scores(
        favorites,
        candidates
    )

    # Calcula as recomendações por compatibilidade.
    scored_candidates = recommend_movies(
        favorites,
        candidates,
        synopsis_scores=synopsis_scores,
        keyword_idf=keyword_idf
    )

    if not scored_candidates:
        print("\nNão foi possível gerar recomendações suficientes.")
        return

    # Seleciona os melhores candidatos para aplicar o MMR.
    top_candidates = scored_candidates[:MMR_POOL_SIZE]

    # Consulta as coleções dos candidatos.
    add_movie_collections([
        movie
        for _, movie, _ in top_candidates
    ])

    # Gera o ranking final considerando diversidade.
    recommendations = select_diverse_movies(
        top_candidates,
        limit=RECOMMENDATION_LIMIT
    )

    # Exibe somente o resultado definitivo.
    show_recommendations(recommendations)


# ==========================================
#              MENU PRINCIPAL
# ==========================================

def main():
    favorites = []

    while True:
        option = show_menu()

        if option == "1":
            explore_catalog(favorites)

        elif option == "2":
            add_favorite(favorites)

        elif option == "3":
            remove_favorite(favorites)

        elif option == "4":
            show_favorites(favorites)

        elif option == "5":
            if not favorites:
                print("\nVocê precisa selecionar pelo menos um filme.")
                continue

            print("\n========== SELEÇÃO FINALIZADA ==========")
            show_favorites(favorites)
            generate_recommendations(favorites)
            break

        else:
            print("\nOpção inválida. Tente novamente.")


if __name__ == "__main__":
    main()
