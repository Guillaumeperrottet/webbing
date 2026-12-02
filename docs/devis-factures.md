# Devis et factures Webbing

Les rubriques **Activité → Devis / Factures** sont réservées au même compte
administrateur et au même second facteur que les autres fonctions de Gestion.
Elles utilisent les tables `ops_billing_*` de la base privée existante. Aucune
connexion à un prestataire de facturation ou à Wisp n’est nécessaire.

## Première utilisation

La migration additive `scripts/gestion/migrations/005-billing.sql` est intégrée
à `pnpm gestion:migrate`. La préparer et la vérifier dans une base isolée avant
son application à l’environnement cible. Une base non initialisée affiche un
message d’attente dans les seules rubriques commerciales ; la supervision
continue à fonctionner.

Dans **Coordonnées**, vérifier l’identité et l’adresse Webbing, saisir l’IBAN,
le titulaire et son adresse complète. L’IBAN fourni dans une capture utilisateur
n’est pas codé en dur dans les sources. Les coordonnées publiques Webbing sont
proposées par défaut. Les factures exigent les coordonnées bancaires avant
finalisation ; les devis peuvent être préparés avant cette étape.

Le module facture en CHF et sans TVA. Le délai proposé est de 30 jours ; les
dates et les conditions se modifient par document. Une modification des paramètres
s’applique au prochain enregistrement d’un brouillon ou à la prochaine création,
jamais à un document déjà émis.

## Utilisation

1. Créer un devis ou une facture et saisir le client, son adresse, le projet,
   l’objet et les prestations. Les clients sont mémorisés pour les prochains
   documents. Les prix sont unitaires : heures, forfait, unité, jour ou mois.
2. Enregistrer le brouillon, puis ouvrir l’aperçu PDF. Les brouillons portent
   une mention explicite et n’ont pas de numéro définitif.
3. Finaliser après vérification : le numéro est attribué dans une transaction
   PostgreSQL et les octets du PDF sont conservés avec le document. Les séries
   `D-AAAA-001` et `F-AAAA-001` sont indépendantes, par année de date du document.
   Les anciennes factures Excel ne sont pas importées automatiquement.
4. Télécharger le PDF, l’envoyer manuellement et le conserver dans Wisp.
   « Finalisé » / « Émise » indique la création définitive du document, pas un
   envoi d’e-mail. L’application n’envoie aucun message au client.
5. Enregistrer manuellement l’acceptation ou le refus du devis, ou le paiement
   intégral d’une facture avec sa date. Un paiement saisi par erreur peut être
   remis à l’état à encaisser. Le retard dépend de l’échéance et du jour suisse.

Une copie d’un document standard repart en brouillon, avec de nouvelles dates et
un nouveau numéro à sa finalisation. Les coordonnées du client et de l’émetteur
sont conservées dans chaque version du document finalisé.

## Acomptes et soldes

Un devis accepté permet une facture complète, un ou plusieurs acomptes successifs,
puis une facture de solde. Finaliser ou annuler un acompte en brouillon avant de
préparer la suite. Une seule facture complète ou de solde active est autorisée
par devis. Les montants cumulés ne peuvent pas dépasser le devis.

Le solde reprend toutes les prestations et le rabais du devis, puis déduit les
acomptes **facturés**, avec leur numéro. Cette déduction ne signifie pas que ces
acomptes ont été payés : leur paiement reste suivi séparément. Les factures liées
au devis autorisent la modification des dates, de l’objet et des remarques ;
les lignes, le client, le rabais et les déductions restent liés au devis.

Une annulation conserve le document et ses événements. Annuler d’abord le solde
avant un acompte qu’il déduit, et toutes les factures liées avant leur devis.
Les paiements partiels, avoirs, QR-factures, signature électronique, envoi automatique
et synchronisation Wisp ne font pas partie de cette première version.

## Conservation et vérifications

Les données, les paramètres et les événements commerciaux sont séparés du journal
technique purgé après 90 jours. Le téléchargement d’un document émis renvoie les
mêmes octets pour une version donnée ; une modification ultérieure des paramètres
ou du générateur ne change pas les PDF conservés. Un déclencheur SQL protège aussi les contenus finalisés et
interdit la suppression des documents. L’export manuel vers Wisp reste à effectuer
par Guillaume. La sauvegarde/restauration de la base privée conserve son propre
cycle opérationnel, à vérifier séparément du téléchargement des PDF.

`pnpm test:billing` vérifie les calculs, les dates et les transitions. Pour la
suite PostgreSQL, définir `WEBBING_BILLING_TEST_DATABASE_URL` vers une base locale
nommée exclusivement `billing_qa`. Le test n’utilise ni `.env.local` ni la variable
de base de production ; il crée puis supprime son propre schéma. Il couvre les
confirmations concurrentes, la numérotation, la conservation du PDF, les montants
d’acompte et de solde et les conflits entre onglets.

La vérification visuelle des PDF doit couvrir un document court sur A4 et un
document de plusieurs pages. Le téléchargement vérifie la session et son second
facteur côté serveur et conserve les en-têtes privés de Gestion.

## Import d’une facture existante

Le bouton **Importer** de la liste des factures accepte un PDF jusqu’à 4 Mo.
L’administrateur renseigne son numéro d’origine, le client, les dates, le total
et l’état de paiement. Le serveur extrait exclusivement la première page ;
les autres pages et les pièces jointes du catalogue PDF ne sont pas conservées.
Le document visuel est préservé et reste téléchargeable sous son numéro d’origine.

Une facture historique payée peut ne pas avoir de date de paiement connue.
Cette date reste alors vide. L’état « Paiement à renseigner » permet aussi de
conserver un paiement inconnu sans afficher automatiquement une dette en retard.
L’état peut ensuite être corrigé, avec journalisation.

La migration additive `006-imported-invoices.sql`, intégrée à `gestion:migrate`,
crée les tables historiques. Leurs contenus et PDF sont immuables. Un import
répété ne duplique pas la facture. Les numéros partagés avec les séries Webbing
sont réservés avant la prochaine émission pour éviter les collisions. L’original
n’est pas remplacé par le nouveau modèle graphique.

## Espace d’essai local

Le drapeau serveur `WEBBING_BILLING_PREVIEW=1` affiche un bandeau d’essai et ajoute
la mention « EXEMPLE · ESPACE D’ESSAI » aux nouveaux PDF générés dans cet espace.
Ce drapeau ne change aucune règle d’accès : mot de passe et second facteur restent
obligatoires. Il ne faut pas le configurer dans l’environnement de production.

L’espace préparé sur le Mac utilise sa propre base PostgreSQL, son certificat et
un compte de démonstration. Les essais et le document historique importé y restent
conservés entre les visites. Aucune facture n’est envoyée automatiquement. La
publication de l’application et la reprise vers l’environnement réel suivent
les règles de publication du dépôt.

Les vérifications de l’import couvrent la page unique, les imports concurrents,
les doublons, l’impossibilité de réécrire le PDF, les numéros réservés et les dates
de paiement inconnues. Elles complètent le parcours manuel du navigateur jusqu’au
téléchargement et les contrôles HTTP des sessions et des origines.

## Clients, bilan et exports

**Clients** regroupe les documents par identifiant client, avec recherche et filtre
par année de facturation. Les factures émises, payées, à encaisser et les brouillons
ont des totaux distincts ; les documents annulés et les devis n’augmentent pas le
chiffre facturé. Un paiement inconnu reste signalé séparément d’une dette confirmée.

**Bilan annuel** présente ces mêmes montants, les totaux par client et les mois
actifs. Les encaissements datés suivent la date de paiement réelle, même lorsque
la facture appartient à une autre année. Une facture historique payée sans date
connue figure dans les factures payées sans être attribuée à un mois. La date peut
être complétée depuis sa fiche sans changer son contenu ou son PDF.

Le bloc **À facturer** affiche les devis acceptés dont le total n’est pas encore
entièrement facturé. Il tient compte des acomptes et signale les brouillons en
cours. Un message de rappel peut être copié depuis une facture à encaisser ; son
envoi reste manuel.

Les exports CSV privés proposent les factures émises, les totaux clients ou les
paiements datés, selon l’année et le client sélectionnés. Les factures en brouillon
et annulées sont exclues de l’export des factures. Les champs texte sont échappés
et protégés contre l’interprétation comme formule dans un tableur.

Un document encore modifiable doit être préparé en **brouillon**, avec ses vraies
prestations, plutôt qu’importé comme original figé. Un numéro souhaité peut être
indiqué ; il n’est réservé qu’à la finalisation, après vérification de son unicité.
Le champ vide conserve la numérotation automatique. Une duplication ou une facture
créée depuis un devis efface le numéro souhaité pour éviter de le réutiliser.

Depuis la fiche **Clients → client → Modifier les coordonnées**, le nom, l’e-mail
et l’adresse complète sont modifiables. L’enregistrement met à jour la fiche et
les devis et factures en brouillon qui ne sont pas liés à un devis accepté, dans
une transaction unique. Les montants et les prestations sont conservés. Les
révisions des brouillons concernés changent pour empêcher un ancien onglet de
réintroduire les coordonnées précédentes. Les documents finalisés, les factures
historiques importées et les factures liées à un devis gardent leurs coordonnées
et leurs PDF d’origine. La mise à jour de la fiche est journalisée et un conflit
entre deux modifications de coordonnées demande une actualisation.

## Modifier un document finalisé

Le bouton **Modifier** permet de corriger une facture ou un devis créé dans
Webbing après sa finalisation. L’enregistrement conserve le numéro, archive le
PDF précédent et crée une nouvelle version. Le bloc **Versions du PDF** permet
de télécharger les anciennes versions, dont les dates, montants et coordonnées
restent conservés. Les téléchargements de versions exigent aussi la session
administrateur avec son second facteur.

La migration additive `007-billing-document-versions.sql` prépare cet historique.
Les archives sont protégées contre les modifications et suppressions ; le
déclencheur de protection du document exige une archive exacte avant toute
correction. Une erreur de génération PDF annule toute la transaction et un
conflit entre deux onglets exige une actualisation.

Les dates et échéances sont modifiables. Les prestations d’une facture payée
restent protégées tant que son paiement n’est pas corrigé. Les factures issues
d’un devis, et les devis ayant déjà des factures liées, gardent leurs montants
et leur client. Un devis accepté ou refusé sans facture liée repasse en attente
d’accord après modification. Les PDF historiques importés gardent leur original.
