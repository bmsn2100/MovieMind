import json

with open("keywords_cache.json", encoding="utf-8") as file:
    cache = json.load(file)

favorites_ids = ["1003596", "157336", "687163"]

for movie_id in favorites_ids:
    print(f"\n========== FILME {movie_id} ==========")

    keywords = cache.get(movie_id, [])

    for keyword in keywords:
        print(f"- {keyword}")

    print(f"Total: {len(keywords)} keywords")