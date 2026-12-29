/* ==========================================
   MOVIEMIND — AJUSTES COMPARTILHADOS DAS PÁGINAS
========================================== */

(() => {
    "use strict";

    function addFavoritesRecommendationNote() {
        const heading = document.querySelector(".favorites-section-heading");
        if (!heading || document.querySelector(".favorites-recommendation-note")) {
            return;
        }

        const note = document.createElement("aside");
        note.className = "favorites-recommendation-note";
        note.innerHTML = `
            <div class="favorites-recommendation-icon" aria-hidden="true">✦</div>
            <div class="favorites-recommendation-content">
                <h3>Seus favoritos também ajudam nas recomendações.</h3>
                <p>
                    Os filmes que você salva ajudam o MovieMind a entender melhor
                    seus gostos e encontrar novas histórias que combinem com você.
                    Sua coleção também participa da construção das próximas recomendações.
                </p>
            </div>
        `;

        heading.insertAdjacentElement("afterend", note);
    }

    function stylePaginationInfo() {
        document.querySelectorAll(".pagination span").forEach(span => {
            const text = span.textContent.trim();
            if (/^Página\s+\d+\s+de\s+\d+$/i.test(text)) {
                span.classList.add("pagination-current-page");
            }
        });
    }

    function applyPageEnhancements() {
        addFavoritesRecommendationNote();
        stylePaginationInfo();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", applyPageEnhancements, { once: true });
    } else {
        applyPageEnhancements();
    }

    // Também cobre paginação recriada pelo JavaScript depois da primeira renderização.
    const observer = new MutationObserver(applyPageEnhancements);
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });
})();
