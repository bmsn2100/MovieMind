
from datetime import date

from movies import (
    search_movies,
    get_popular_movies,
    get_top_rated_movies,
    get_recent_movies
)


# ==========================================
#             IDENTIFICAÇÃO
# ==========================================

def normalize_movie_id(movie):

    try:
        return int(movie.get("id"))
    except (TypeError, ValueError, AttributeError):
        return None


# ==========================================
#              MENU PRINCIPAL
# ==========================================

def show_menu():

    print("\n" + "=" * 40)
    print("              MOVIEMIND")
    print("=" * 40)

    print("\n1. Explorar catálogo de filmes")
    print("2. Pesquisar e adicionar favorito")
    print("3. Remover filme dos favoritos")
    print("4. Ver meus favoritos")
    print("5. Gerar recomendações")

    print("\n" + "=" * 40)

    return input("\nEscolha uma opção: ").strip()


# ==========================================
#            ADICIONAR FAVORITO
# ==========================================

def add_favorite(favorites):

    search = input("\nDigite o nome do filme: ").strip()

    if not search:
        print("\nDigite um nome válido.")
        return

    results = search_movies(search)

    if not results:
        print("\nNenhum filme encontrado.")
        return

    print("\n========== RESULTADOS ==========")

    for index, movie in enumerate(results, start=1):

        release_date = movie.get("release_date", "")
        year = release_date[:4] if release_date else "Ano desconhecido"

        print(
            f"{index}. "
            f"{movie.get('title', 'Título desconhecido')} "
            f"({year})"
        )

    print("0. Cancelar")

    choice = input(
        "\nEscolha o filme que deseja adicionar: "
    ).strip()

    if not choice.isdigit():
        print("\nOpção inválida.")
        return

    choice = int(choice)

    if choice == 0:
        print("\nOperação cancelada.")
        return

    if not 1 <= choice <= len(results):
        print("\nFilme não encontrado nessa posição.")
        return

    selected_movie = results[choice - 1]
    selected_id = normalize_movie_id(selected_movie)

    if selected_id is None:
        print("\nNão foi possível adicionar esse filme.")
        return

    favorite_ids = {
        normalize_movie_id(movie)
        for movie in favorites
    }

    if selected_id in favorite_ids:
        print("\nEsse filme já está nos seus favoritos.")
        return

    selected_movie["id"] = selected_id
    favorites.append(selected_movie)

    print(
        f"\n{selected_movie.get('title', 'Filme')} "
        "foi adicionado aos favoritos!"
    )


# ==========================================
#             VER FAVORITOS
# ==========================================

def show_favorites(favorites):

    print("\n========== SEUS FAVORITOS ==========")

    if not favorites:
        print("Você ainda não adicionou nenhum filme.")
        return

    for index, movie in enumerate(favorites, start=1):

        release_date = movie.get("release_date", "")
        year = release_date[:4] if release_date else "Ano desconhecido"

        genres = ", ".join(
            movie.get("genres", [])
        ) or "Não informado"

        print(
            f"\n{index}. "
            f"{movie.get('title', 'Título desconhecido')} "
            f"({year})"
        )

        print(f"   Gêneros: {genres}")


# ==========================================
#           REMOVER FAVORITO
# ==========================================

def remove_favorite(favorites):

    if not favorites:
        print("\nVocê não possui filmes favoritos para remover.")
        return

    show_favorites(favorites)

    choice = input(
        "\nDigite o número do filme que deseja remover "
        "(0 para cancelar): "
    ).strip()

    if not choice.isdigit():
        print("\nOpção inválida.")
        return

    choice = int(choice)

    if choice == 0:
        print("\nOperação cancelada.")
        return

    if not 1 <= choice <= len(favorites):
        print("\nNúmero inválido.")
        return

    removed_movie = favorites.pop(choice - 1)

    print(
        f"\n{removed_movie.get('title', 'Filme')} "
        "foi removido dos favoritos."
    )


# ==========================================
#           EXPLORAR CATÁLOGO
# ==========================================

def explore_catalog(favorites):

    while True:

        print("\n========== EXPLORAR CATÁLOGO ==========")
        print("1. Filmes populares")
        print("2. Mais bem avaliados")
        print("3. Lançamentos recentes")
        print("4. Voltar")

        option = input("\nEscolha uma opção: ").strip()

        if option == "4":
            return

        if option not in ("1", "2", "3"):
            print("\nOpção inválida.")
            continue

        page = 1

        while True:

            if option == "1":
                movies, total_pages = get_popular_movies(page)
                title = "FILMES POPULARES"

            elif option == "2":
                movies, total_pages = get_top_rated_movies(page)
                title = "FILMES MAIS BEM AVALIADOS"

            else:
                movies, total_pages = get_recent_movies(page)
                title = "LANÇAMENTOS RECENTES"

            action = show_catalog(
                movies,
                favorites,
                title,
                page
            )

            if action == "next":

                if page < total_pages:
                    page += 1
                else:
                    print("\nVocê já está na última página.")

            elif action == "previous":

                if page > 1:
                    page -= 1

            elif action == "back":
                break


# ==========================================
#             EXIBIR CATÁLOGO
# ==========================================

def show_catalog(movies, favorites, title, page):

    if not movies:
        print("\nNenhum filme encontrado.")
        return "stay"

    print("\n" + "=" * 50)
    print(f"{title:^50}")
    print(f"{'PÁGINA ' + str(page):^50}")
    print("=" * 50)

    start = (page - 1) * 20 + 1
    end = start + len(movies) - 1

    for index, movie in enumerate(movies, start=start):

        release_date = movie.get("release_date", "")

        year = (
            release_date[:4]
            if release_date
            else "Ano desconhecido"
        )

        if release_date:

            try:
                formatted_date = date.fromisoformat(
                    release_date
                ).strftime("%d/%m/%Y")

            except ValueError:
                formatted_date = "Data não informada"

        else:
            formatted_date = "Data não informada"

        rating = movie.get("vote_average", 0)

        genres = ", ".join(
            movie.get("genres", [])
        ) or "Não informado"

        print(
            f"\n[{index}] "
            f"{movie.get('title', 'Título desconhecido')} "
            f"({year})"
        )

        print(f"    Nota: {rating:.1f}/10")
        print(f"    Gêneros: {genres}")
        print(f"    Lançamento: {formatted_date}")
        print("-" * 50)

    print("\n========== OPÇÕES ==========")
    print(f"[{start} a {end}] Adicionar aos favoritos")
    print("[P] Próxima página")

    if page > 1:
        print("[A] Página anterior")

    print("[0] Voltar")

    choice = input(
        "\nEscolha uma opção: "
    ).strip().lower()

    if choice == "0":
        return "back"

    if choice == "p":
        return "next"

    if choice == "a":
        return "previous"

    if not choice.isdigit():
        print("\nOpção inválida.")
        return "stay"

    choice = int(choice)

    if not start <= choice <= end:
        print("\nFilme não encontrado.")
        return "stay"

    selected_movie = movies[choice - start]
    selected_id = normalize_movie_id(selected_movie)

    if selected_id is None:
        print("\nNão foi possível adicionar esse filme.")
        return "stay"

    favorite_ids = {
        normalize_movie_id(movie)
        for movie in favorites
    }

    if selected_id in favorite_ids:
        print("\nEsse filme já está nos seus favoritos.")
        return "stay"

    selected_movie["id"] = selected_id
    favorites.append(selected_movie)

    print(
        f"\n{selected_movie.get('title', 'Filme')} "
        "foi adicionado aos favoritos!"
    )

    return "stay"
