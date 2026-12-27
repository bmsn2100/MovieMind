
from flask import Flask, render_template, jsonify

from movies import (
    get_popular_movies,
    get_top_rated_movies,
    get_recent_movies,
    search_movies
)


app = Flask(__name__)


# ==========================================
#              PÁGINA INICIAL
# ==========================================

@app.route("/")
def home():
    return render_template("index.html")


# ==========================================
#             CATÁLOGO DA TMDB
# ==========================================

@app.route("/api/catalog")
def catalog():
    movies, total_pages = get_popular_movies(page=1)

    return jsonify({
        "movies": movies,
        "total_pages": total_pages
    })


# ==========================================
#             FILMES MAIS AVALIADOS
# ==========================================

@app.route("/api/top-rated")
def top_rated():
    movies, total_pages = get_top_rated_movies(page=1)

    return jsonify({
        "movies": movies,
        "total_pages": total_pages
    })


# ==========================================
#             LANÇAMENTOS RECENTES
# ==========================================

@app.route("/api/recent")
def recent():
    movies, total_pages = get_recent_movies(page=1)

    return jsonify({
        "movies": movies,
        "total_pages": total_pages
    })


# ==========================================
#              PESQUISA
# ==========================================

@app.route("/api/search")
def search():
    from flask import request

    query = request.args.get("q", "")

    movies = search_movies(query)

    return jsonify({
        "movies": movies
    })


# ==========================================
#                EXECUÇÃO
# ==========================================

if __name__ == "__main__":
    app.run(debug=True)
