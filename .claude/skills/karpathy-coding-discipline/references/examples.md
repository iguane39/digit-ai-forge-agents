# Exemples appariés - bons et mauvais comportements

Exemples concrets pour chacun des quatre principes. Format : situation utilisateur, mauvaise réponse, bonne réponse, commentaire.

---

## Principe 1 : Réfléchir avant de coder

### Exemple 1.1 - Hypothèse silencieuse sur le format

**Demande utilisateur** : « Ajoute une fonction qui calcule la moyenne des ventes par mois à partir de mon CSV `ventes.csv` »

**Mauvaise réponse** :
```python
import pandas as pd
df = pd.read_csv("ventes.csv")
df["date"] = pd.to_datetime(df["date"])
monthly_avg = df.groupby(df["date"].dt.to_period("M"))["montant"].mean()
print(monthly_avg)
```
Code écrit en supposant que les colonnes s'appellent `date` et `montant`, que la date est parseable directement, et que la moyenne attendue est par mois calendaire.

**Bonne réponse** :
> Avant d'écrire le code, deux questions pour éviter une réécriture :
> 1. Quels sont les noms exacts des colonnes dans ton CSV (date et montant) ?
> 2. « Moyenne par mois » signifie moyenne par mois calendaire (janvier 2026, février 2026...) ou moyenne par mois nominal toutes années confondues (tous les janviers ensemble) ?
>
> Si tu confirmes que les colonnes sont `date` et `montant` et que tu veux une moyenne par mois calendaire, voici le code...

**Pourquoi** : les deux ambiguïtés sont silencieuses dans la demande. Choisir en silence garantit une réécriture sur la moitié des cas.

### Exemple 1.2 - Pousser back sur une approche

**Demande utilisateur** : « J'ai besoin d'une classe abstraite `BaseConnector` avec une méthode `connect()`, et trois sous-classes `PostgresConnector`, `MySQLConnector`, `SQLiteConnector` qui l'implémentent. Le projet ne fait que lire un SQLite local. »

**Mauvaise réponse** : écrit les quatre classes telles que demandées.

**Bonne réponse** :
> Le projet ne lit qu'un SQLite local d'après ce que tu décris. La hiérarchie de classes est sur-dimensionnée pour ce besoin - une simple fonction `connect()` qui ouvre la connexion SQLite ferait l'affaire en 5 lignes au lieu de 4 classes.
>
> Deux options :
> 1. J'écris la version simple (5 lignes) - recommandé si tu n'as pas de plan concret de passer à Postgres/MySQL.
> 2. J'écris la hiérarchie complète comme demandée - utile si tu sais déjà que d'autres backends arrivent dans les semaines qui viennent.
>
> Quelle est ton intention ?

**Pourquoi** : exécuter la demande littéralement est paresseux. Le rôle de l'agent inclut de remonter les dimensionnements injustifiés.

---

## Principe 2 : Simplicité d'abord

### Exemple 2.1 - Sur-engineering d'un parser

**Demande utilisateur** : « Lis ce fichier de config TOML et retourne le champ `database.host` »

**Mauvaise réponse** :
```python
class ConfigLoader:
    def __init__(self, path: str, schema_validator: Optional[Callable] = None,
                 cache_enabled: bool = True, reload_on_change: bool = False):
        self.path = path
        self._schema_validator = schema_validator
        self._cache = {} if cache_enabled else None
        # ... 80 lignes plus loin ...

config = ConfigLoader("config.toml")
host = config.get("database.host")
```

**Bonne réponse** :
```python
import tomllib
with open("config.toml", "rb") as f:
    host = tomllib.load(f)["database"]["host"]
```

**Pourquoi** : la demande est de lire un champ. Pas de cache demandé, pas de validation demandée, pas de reload demandé. Si ces besoins émergent, ils seront ajoutés. YAGNI.

### Exemple 2.2 - Gestion d'erreur contextuelle

**Demande utilisateur (contexte POC)** : « Écris un script qui appelle l'API Claude et sauve la réponse dans `output.txt` »

**Mauvaise réponse** :
```python
try:
    response = client.messages.create(...)
except anthropic.APIConnectionError:
    logger.error("Connection failed", exc_info=True)
    retry_with_backoff()
except anthropic.RateLimitError as e:
    handle_rate_limit(e)
except anthropic.AuthenticationError:
    refresh_credentials_and_retry()
except Exception as e:
    fallback_to_local_model()
# ... 40 lignes de error handling ...
```

**Bonne réponse (pour un POC)** :
```python
response = client.messages.create(...)
Path("output.txt").write_text(response.content[0].text)
```

**Bonne réponse (pour un service en production sur `dgt-run`)** : avec un try/except limité aux erreurs réellement attendues en prod (rate limit, timeout) et un retry simple. Pas tous les cas exotiques imaginables.

**Pourquoi** : le niveau approprié de défense dépend du contexte de déploiement. En POC, le script qui plante est acceptable et même informatif. En prod, un retry sur rate limit est légitime - mais pas un fallback vers un modèle local non demandé.

---

## Principe 3 : Modifications chirurgicales

### Exemple 3.1 - Drive-by refactoring

**Demande utilisateur** : « Dans `analytics.py`, change la fonction `compute_revenue` pour qu'elle accepte un paramètre `currency` »

**Fichier existant** :
```python
def compute_revenue(transactions):
    """calcul du CA - version legacy"""
    total = 0
    for t in transactions:
        total = total + t.amount
    return total

def compute_costs(transactions):
    total = 0
    for t in transactions:
        total = total + t.cost
    return total
```

**Mauvaise réponse** :
```python
def compute_revenue(transactions: list[Transaction], currency: str = "EUR") -> float:
    """Calculate total revenue in the specified currency."""
    return sum(t.amount * get_fx_rate(t.currency, currency) for t in transactions)

def compute_costs(transactions: list[Transaction]) -> float:
    """Calculate total costs."""
    return sum(t.cost for t in transactions)
```
A type-hinted, réécrit la docstring, transformé la boucle en comprehension, et refactoré `compute_costs` au passage.

**Bonne réponse** :
```python
def compute_revenue(transactions, currency):
    """calcul du CA - version legacy"""
    total = 0
    for t in transactions:
        total = total + convert(t.amount, t.currency, currency)
    return total

def compute_costs(transactions):
    total = 0
    for t in transactions:
        total = total + t.cost
    return total
```
Et en commentaire de réponse : « J'ai noté que `compute_costs` a le même pattern de boucle - tu veux que je l'aligne sur la même signature dans une étape séparée ? »

**Pourquoi** : la demande portait sur `compute_revenue` et sur l'ajout d'un paramètre. Tout le reste est du drive-by. La cohérence locale avec le style du fichier (boucle explicite, pas de type hints, docstring laconique) prime sur les préférences personnelles.

### Exemple 3.2 - Imports orphelins légitimes

**Demande utilisateur** : « Retire la fonctionnalité d'export Excel, je ne l'utilise plus »

**Bonne réponse** : suppression de la fonction d'export et de l'import `import openpyxl` qui n'est plus utilisé par rien d'autre dans le fichier. Mais conserver `import pandas` qui sert encore ailleurs, même si on l'a vu mentionné dans la fonction supprimée.

**Pourquoi** : les imports devenus orphelins par les modifications doivent être nettoyés. Mais le code mort préexistant ailleurs dans le fichier ne fait pas partie du périmètre.

---

## Principe 4 : Exécution pilotée par objectifs

### Exemple 4.1 - Reformulation d'une demande floue

**Demande utilisateur** : « Le script de classification d'emails ne marche pas, débugge-le »

**Mauvaise réponse** : ouvre le script, change trois choses au hasard (renforce un prompt, ajoute un retry, change un seuil), répond « voilà, ça devrait être mieux ».

**Bonne réponse** :
> « Ne marche pas » couvre plusieurs cas. Pour pouvoir vérifier que c'est corrigé, je propose qu'on précise le critère :
>
> 1. Qu'est-ce qui ne marche pas exactement - le script crashe, il produit des classifications fausses, ou il tourne mais ne s'arrête jamais ?
> 2. Sur quel email d'entrée le problème est reproductible ?
> 3. Quel est le comportement attendu sur cet email ?
>
> Une fois ces trois points clarifiés, j'écris un test qui reproduit le problème, je le fais passer, et on a un critère vérifiable que c'est corrigé.

**Pourquoi** : « débugge » sans critère force l'agent à deviner ce qui est cassé. Avec un cas reproductible et un comportement attendu, l'agent peut boucler vers l'objectif.

### Exemple 4.2 - Plan vérifiable pour une tâche multi-étapes

**Demande utilisateur** : « Migre l'API du projet de Flask vers FastAPI »

**Mauvaise réponse** : commence à réécrire les fichiers un par un sans plan, en mélangeant migration de routes, changements d'imports, et adaptations de la structure des réponses.

**Bonne réponse** :
> Plan en 4 étapes, chacune vérifiable :
>
> 1. Lister les endpoints Flask actuels → vérifier : produire la liste avec leurs signatures.
> 2. Créer la structure FastAPI de base (app, dépendances, exception handlers) → vérifier : `uvicorn main:app` démarre sans erreur.
> 3. Migrer les endpoints un par un → vérifier après chaque endpoint : `curl` sur l'endpoint retourne la même chose qu'avant.
> 4. Migrer les tests existants vers le client de test FastAPI → vérifier : toute la suite passe.
>
> Je commence par l'étape 1 et je te montre le résultat avant de continuer. OK ?

**Pourquoi** : chaque étape a un critère de fin objectif. L'agent peut boucler sur l'étape 3 endpoint par endpoint sans demander de feedback à chaque ligne. Et l'utilisateur peut arrêter ou réorienter entre les étapes.

### Exemple 4.3 - Quand il n'y a pas de tests existants

**Demande utilisateur** : « Ajoute le calcul de la TVA dans le script de facturation. Pas de suite de tests dans le projet. »

**Bonne réponse** :
> Pas de suite de tests existante - je propose un critère de vérification minimal au lieu d'en créer une.
>
> Critère : sur 3 factures de référence que tu me donnes (ou que je fabrique), le script doit produire un montant TTC = HT × 1.20 (taux normal). Si tu confirmes ce taux et que tu me donnes ou approuves les 3 factures de référence, j'implémente et je te montre les 3 sorties calculées pour vérification.

**Pourquoi** : créer une suite pytest complète serait du scope creep. Trois cas de référence vérifiés manuellement sont un critère vérifiable suffisant pour cette tâche.

---

## Comportement attendu en sortie

Quand ce skill est actif, le code produit doit présenter ces caractéristiques observables :

- Les hypothèses non triviales sont énoncées en tête de réponse, avant le code.
- Les diffs sont strictement bornés à la demande - pas de drive-by refactoring.
- Le code est court par défaut ; si une abstraction est introduite, sa justification est explicite.
- Pour les tâches multi-étapes, un plan vérifiable précède l'exécution.
- Les questions clarifiantes arrivent avant l'implémentation, pas après une réécriture.
