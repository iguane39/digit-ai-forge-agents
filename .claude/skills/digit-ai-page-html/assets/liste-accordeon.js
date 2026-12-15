/* Digit-AI — Liste en accordeon (TF-3246, RT-67 du lot Produit-84 20261215e, 15/12/2026).
   LE FAIT. Le porteur demande « liste et accordeons pour les details » ; la session rend 12 details en grille de 2 a 4
   colonnes, tous les oracles du socle rendent PASS, et le porteur refuse : « la liste accordeon n'est pas la ». Une liste
   en accordeon se rend en LIGNES EMPILEES pleine largeur (chevron, titre, « Tout deplier / Tout replier », impression
   depliee), jamais en grille de cartes repliables : L43 de check_html le juge.
   Contrat de marquage (feuille : liste-accordeon.css) :
     <div class="accordeon" data-accordeon data-colonne-ok="liste de prose à la mesure de lecture, centrée">
       <div class="acc-commandes" hidden>
         <button type="button" data-acc-tout="ouvrir">Tout déplier</button>
         <button type="button" data-acc-tout="fermer">Tout replier</button>
       </div>
       <details class="acc-item" id="q-1">
         <summary><span class="acc-num">1</span> <span class="acc-titre">…</span> <span class="acc-meta">…</span></summary>
         <div class="acc-corps">… le detail …</div>
       </details>
       …
     </div>
   Comportement : l'element natif details s'ouvre et se ferme au clic et au clavier, sans script. Le script cable les
   commandes puis les montre (sans lui, elles restent masquees : une affordance est cablee ou n'existe pas) ; un #hash
   qui vise un element de la liste, ou un element dans son detail, l'ouvre ; avant une impression du navigateur, toute
   la liste s'ouvre, et chaque element reprend son etat apres. La feuille deplie aussi la liste sous media print
   (::details-content), pour l'export PDF qui n'emet pas ces evenements.
   S'initialise seul au chargement ; DigitAIListeAccordeon.initAll(racine) pour une liste ajoutee apres coup. */
(function (root) {
  'use strict';

  function elements(liste) {
    return Array.prototype.filter.call(liste.children, function (e) { return e.tagName === 'DETAILS'; });
  }

  function init(liste) {
    if (!liste || liste.getAttribute('data-acc-ready') === '1') return null;
    var items = elements(liste);
    if (!items.length) return null;
    function tout(ouvrir) { items.forEach(function (d) { d.open = ouvrir; }); }

    var commandes = liste.querySelector('.acc-commandes');
    if (commandes) {
      Array.prototype.forEach.call(commandes.querySelectorAll('[data-acc-tout]'), function (b) {
        b.addEventListener('click', function () { tout(b.getAttribute('data-acc-tout') === 'ouvrir'); });
      });
      commandes.hidden = false;
    }

    function ouvrirDepuisHash() {
      var h = location.hash ? location.hash.slice(1) : '';
      if (!h) return;
      var cible = document.getElementById(h);
      if (!cible || !liste.contains(cible)) return;
      var d = cible.closest ? cible.closest('details') : null;
      if (d && items.indexOf(d) >= 0) { d.open = true; if (cible.scrollIntoView) cible.scrollIntoView(); }
    }
    window.addEventListener('hashchange', ouvrirDepuisHash);
    ouvrirDepuisHash();

    var avant = null;
    window.addEventListener('beforeprint', function () {
      avant = items.map(function (d) { return d.open; });
      tout(true);
    });
    window.addEventListener('afterprint', function () {
      if (avant) items.forEach(function (d, i) { d.open = avant[i]; });
      avant = null;
    });

    liste.setAttribute('data-acc-ready', '1');
    return { ouvrirTout: function () { tout(true); }, fermerTout: function () { tout(false); }, elements: items };
  }

  function initAll(racine) {
    var scope = racine || document;
    return Array.prototype.map.call(scope.querySelectorAll('[data-accordeon]'), init).filter(Boolean);
  }

  root.DigitAIListeAccordeon = { init: init, initAll: initAll };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { initAll(); });
    else initAll();
  }
})(typeof window !== 'undefined' ? window : this);
