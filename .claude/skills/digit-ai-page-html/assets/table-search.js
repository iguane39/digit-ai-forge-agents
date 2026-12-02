/* Digit-AI — Recherche d'un tableau : elle MASQUE les lignes qui ne correspondent pas.
   Socle commun : voir references/composant-recherche-tableau.md (règle L4, oracle G14).
   Viewer-only : le JS ne s'exécute pas à l'export WeasyPrint ; la règle @media print du livrable
   doit réafficher tr[hidden] et tr[data-rech-cache].

   LE FAIT (TF-3014, Produit-82, 02/12/2026). La règle L4 « filtre, tri et recherche » se disait
   tenue avec find-in-page.js, qui SURLIGNE sans masquer. Chez le produit, sur une table de 45
   lignes, la saisie d'un nom laissait 45 lignes sur 45 et affichait « 1 occurrence » : le porteur
   a jugé la recherche cassée. Une recherche de TABLEAU est un filtre : une ligne qui ne
   correspond pas n'est plus vue. find-in-page.js reste le composant des documents parcourus ;
   ce composant est celui des tableaux.

   CE QU'IL FAIT
     DigitAITableSearch.init(champ, table [, { compteur }])   -> { appliquer, effacer, requete, detruire }
     DigitAITableSearch.initAll(racine)                        pour chaque champ <input data-table-search="id-de-la-table">
   - La saisie se compare à chaque ligne de données, sans tenir compte de la casse ni des accents ;
     plusieurs mots se lisent ET (« jean dupont » trouve « Dupont, Jean »). Le texte d'un bouton,
     d'une liste, d'une option ou d'une étiquette n'est pas du contenu : il ne se cherche pas
     (même règle que find-in-page.js).
   - Une ligne qui ne correspond pas porte `data-rech-cache` ; son masquage passe par l'arbitrage
     partagé (visibilite-lignes.js), qui calcule la disjonction de TOUS les mécanismes : une
     ligne est vue quand la recherche ET les filtres de colonne (table-filters.js) ET les autres
     mécanismes déclarés la laissent voir. `data-rech-cache` est l'attribut que kpi-filter.js
     connaît déjà sous le nom de « recherche ». Sans l'arbitrage chargé, la ligne reçoit `hidden`.
   - Les lignes `tr[data-detail]` suivent leur ligne mère ; la ligne d'état vide `tr[data-tf-empty]`
     du composant de filtres n'est pas une donnée.
   - Le compteur « N lignes sur M » : celui du composant de filtres quand le tableau en porte un
     (la recherche lui redonne la main, il recompte avec la disjonction) ; sinon l'élément
     `[data-ts-count-for="id-de-la-table"]` ou `opts.compteur`, en aria-live.
   - Effacer la saisie rend les lignes que la recherche masquait, jamais celles qu'un filtre de
     colonne masque encore. « Tout réafficher » de l'état vide du composant de filtres vide aussi
     la saisie, sinon il proposerait un bouton sans effet.
   - Le champ publie `data-ts-for` (l'identifiant de sa table, ou la liste des identifiants séparés
     par une espace quand un même champ commande plusieurs tables) et le tableau `data-ts-ready="1"` :
     c'est ce que lit oracle-filtres-tableau (G14) pour savoir que cette table porte une recherche.
     Un même champ peut aussi servir find-in-page.js : il surligne le document pendant que ce
     composant masque les lignes de chaque table.

   Câblage minimal. Le marquage se décrit en mots, sans balise : cet asset s'inline, et un oracle
   qui lit la page à plat prendrait une balise de table écrite ici pour une table de la page.
     · un champ de saisie de type search, avec data-table-search="<id de la table>" et un nom
       accessible (aria-label ou étiquette) ;
     · pour une table qui porte le composant de filtres : son compteur data-tf-count-for, que le
       composant de filtres tient ; pour une table sans lui : un élément data-ts-count-for="<id>"
       en aria-live, que ce composant tient ;
     · les scripts visibilite-lignes.js, table-filters.js puis ce fichier, ou leurs copies inlinées,
       puis un appel de DigitAITableFilters.initAll(document) et de DigitAITableSearch.initAll(document).
   L'ordre d'initialisation entre ce composant et celui des filtres est indifférent.

   CSS attendu : aucun. Print : la règle du livrable réaffiche les lignes masquées,
     @media print { tr[hidden], tr[data-rech-cache] { display: table-row !important; } } */
(function (root) {
  'use strict';

  var ATTR = 'data-rech-cache';
  var COMMANDES = /^(BUTTON|SELECT|OPTION|LABEL|SCRIPT|STYLE)$/i;

  function arbitrage() { return root.DigitAIRowVisibility || null; }

  /* Casse et accents ignorés ; les espaces se compactent. */
  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/\s+/g, ' ').trim();
  }

  /* Les lignes de données du premier corps, comme corps() de table-filters.js : ni le dépliant
     d'une ligne (tr[data-detail]) ni la ligne d'état vide du composant (tr[data-tf-empty]). */
  function corps(table) {
    var tb = table.tBodies && table.tBodies[0];
    return tb ? Array.prototype.slice.call(tb.rows).filter(function (tr) {
      return !tr.hasAttribute('data-detail') && !tr.hasAttribute('data-tf-empty');
    }) : [];
  }

  /* Le texte à chercher dans une ligne : celui de ses cellules, sans celui d'une commande. Les nœuds
     texte d'une même cellule se COLLENT : un surlignage (find-in-page.js sur le même champ) coupe
     « Hugo » en « Hug » et « o », et les joindre par une espace rendrait la cellule introuvable.
     Les cellules, elles, se séparent d'une espace. */
  function texteDeLigne(tr) {
    var cellules = [];
    Array.prototype.forEach.call(tr.cells, function (cellule) {
      var w = document.createTreeWalker(cellule, NodeFilter.SHOW_TEXT, null);
      var morceaux = [], n;
      while ((n = w.nextNode())) {
        var ecarte = false;
        for (var a = n.parentNode; a && a !== cellule; a = a.parentNode) {
          if (a.nodeType === 1 && COMMANDES.test(a.nodeName)) { ecarte = true; break; }
        }
        if (!ecarte) morceaux.push(n.nodeValue);
      }
      cellules.push(morceaux.join(''));
    });
    return norm(cellules.join(' '));
  }

  /* Une ligne correspond quand chaque mot de la saisie est dans son texte. */
  function correspond(texte, requete) {
    var mots = norm(requete).split(' ');
    for (var i = 0; i < mots.length; i++) {
      if (mots[i] && texte.indexOf(mots[i]) === -1) return false;
    }
    return true;
  }

  /* La liste des tables qu'un champ commande, tenue dans data-ts-for (séparée par des espaces). */
  function tablesDuChamp(champ) {
    return (champ.getAttribute('data-ts-for') || '').split(' ').filter(Boolean);
  }

  function init(champ, table, opts) {
    opts = opts || {};
    if (!champ || !table) return null;
    if (table.__tsApi && table.__tsApi.champ === champ) return table.__tsApi;
    if (!table.id) table.id = 'ts-' + Math.random().toString(36).slice(2, 8);
    var V = arbitrage();
    if (V) V.register(ATTR);

    var compteur = opts.compteur
      || document.querySelector('[data-ts-count-for="' + table.id + '"]');
    var api = { champ: champ, table: table };

    function masquer(tr, oui) {
      if (V) { if (oui) V.masquer(tr, ATTR); else V.demasquer(tr, ATTR); return; }
      /* Repli : l'arbitrage n'est pas chargé sur cette page. */
      if (oui) tr.setAttribute(ATTR, ''); else tr.removeAttribute(ATTR);
      tr.hidden = oui;
      var d = tr.nextElementSibling;
      if (oui && d && d.hasAttribute('data-detail')) d.hidden = true;
    }

    function visible(tr) { return !tr.hidden && tr.style.display !== 'none'; }

    function appliquer() {
      var requete = champ.value;
      var lignes = corps(table);
      lignes.forEach(function (tr) {
        masquer(tr, !!norm(requete) && !correspond(texteDeLigne(tr), requete));
      });
      var filtres = table.__tfApi;
      if (filtres && typeof filtres.appliquer === 'function') {
        /* Le composant de filtres recompte avec la disjonction et tient son compteur. */
        filtres.appliquer();
      } else if (compteur) {
        var n = lignes.filter(visible).length;
        compteur.textContent = n + ' ligne' + (n > 1 ? 's' : '') + ' sur ' + lignes.length;
        compteur.classList.toggle('zero', n === 0);
        if (!compteur.hasAttribute('aria-live')) compteur.setAttribute('aria-live', 'polite');
      }
    }

    function effacer() {
      champ.value = '';
      appliquer();
    }

    function surReinitialisation(ev) {
      if (ev.target && ev.target.closest && ev.target.closest('.tf-reset')) effacer();
    }

    champ.addEventListener('input', appliquer);
    champ.addEventListener('search', appliquer);
    table.addEventListener('click', surReinitialisation);
    var anciennes = tablesDuChamp(champ), liste = anciennes.slice();
    if (liste.indexOf(table.id) === -1) liste.push(table.id);
    /* aria-controls suit la liste tant que c'est ce composant qui l'a posé ; un aria-controls de la page reste le sien. */
    if (!champ.hasAttribute('aria-controls') || champ.getAttribute('aria-controls') === anciennes.join(' ')) {
      champ.setAttribute('aria-controls', liste.join(' '));
    }
    champ.setAttribute('data-ts-for', liste.join(' '));
    table.setAttribute('data-ts-ready', '1');
    table.__tsApi = api;

    api.appliquer = appliquer;
    api.effacer = effacer;
    api.requete = function () { return champ.value; };
    api.detruire = function () {
      champ.removeEventListener('input', appliquer);
      champ.removeEventListener('search', appliquer);
      table.removeEventListener('click', surReinitialisation);
      champ.value = '';
      appliquer();
      var restantes = tablesDuChamp(champ).filter(function (id) { return id !== table.id; });
      if (champ.getAttribute('aria-controls') === tablesDuChamp(champ).join(' ')) {
        if (restantes.length) champ.setAttribute('aria-controls', restantes.join(' ')); else champ.removeAttribute('aria-controls');
      }
      if (restantes.length) champ.setAttribute('data-ts-for', restantes.join(' ')); else champ.removeAttribute('data-ts-for');
      table.removeAttribute('data-ts-ready');
      try { delete table.__tsApi; } catch (e) { table.__tsApi = null; }
    };

    if (norm(champ.value)) appliquer();   /* un champ pré-rempli par le navigateur filtre dès l'ouverture */
    return api;
  }

  function initAll(racine, opts) {
    var scope = racine || document;
    return Array.prototype.map.call(scope.querySelectorAll('input[data-table-search]'), function (champ) {
      var table = document.getElementById(champ.getAttribute('data-table-search'));
      return init(champ, table, opts);
    });
  }

  root.DigitAITableSearch = { init: init, initAll: initAll, norm: norm, correspond: correspond };
})(typeof window !== 'undefined' ? window : this);
