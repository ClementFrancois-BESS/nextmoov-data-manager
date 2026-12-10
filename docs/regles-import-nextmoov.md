Règles pour NextMoov Data Manager
Ce document décrit ce que NextMoov attend d'un fichier CSV réimporté. Tout ce qui suit a été vérifié dans le code de NextMoov le 2026-12-10.

Ce que fait le fichier de retour
NextMoov exporte des contacts trouvés par son moteur, en attente de décision. Le Data Manager les qualifie, puis le fichier est réimporté dans NextMoov. À l'import, chaque ligne est validée (le contact part dans le Réseau, visible et achetable par les joueurs) ou refusée (le contact est écarté). Dans les deux cas elle quitte la file d'attente.

Le Data Manager ne crée jamais de contact. L'import ne sait que trancher sur des lignes déjà trouvées par le moteur. Une ligne ajoutée au fichier sera comptée « référence inconnue » et ignorée.

Règle absolue : la Référence
La colonne Référence identifie la ligne. Elle doit être recopiée à l'identique, sans espace ajouté, sans mise en forme, sans conversion.

C'est une empreinte de 20 caractères, chiffres et lettres a–f uniquement : 33033cfa82015e30581c.

Ne jamais la modifier, la régénérer, la renuméroter.
Ne jamais la laisser vide.
Attention au tableur : une référence comme 1a25e9990b9072488157 ne doit pas être lue comme un nombre. Garder la colonne en texte.
Sans cette colonne, le fichier entier est refusé. Avec une référence fausse, la ligne est ignorée en silence.

Les colonnes
Seules ces huit en-têtes sont lues. L'ordre est libre, la casse et les accents n'ont pas d'importance.

En-tête	Effet
Référence	identifie la ligne — obligatoire
Fonction	remplace le rôle du contact
Nom	remplace le nom de la personne
Contact	remplace l'e-mail ou le téléphone
Niveau	remplace le niveau du club
Valider	décide du sort de la ligne
Club, Pays	lus mais sans effet sur une ligne en attente
Toute autre colonne est ignorée sans erreur : on peut en ajouter autant qu'on veut pour le travail interne (score, notes, date de traitement). Les colonnes Catégorie et Source ne sont pas reprises.

La colonne Valider
C'est elle, et elle seule, qui déclenche l'action.

Valeur	Résultat
oui	le contact est publié dans le Réseau, avec les corrections de la ligne
non	le contact est refusé, il disparaît de la file
vide	rien ne se passe — la ligne reste en attente et ses corrections sont ignorées
Sont acceptés pour oui : oui, o, x, yes, y, vrai, true, 1. Pour non : non, n, no, faux, false, 0. La casse et les accents sont sans importance.

Une ligne corrigée mais laissée vide dans Valider ne change rien. C'est l'erreur la plus fréquente.

Comment écrire la Fonction
NextMoov reclasse la fonction dans son propre vocabulaire. Bien l'écrire décide de ce que verra le joueur.

Ce qui marche et garde la catégorie :

Écrire	Devient
Entraîneur U15 ou Entraîneur · U15	Entraîneur U15
Entraîneur · Équipe première / Senior	Entraîneur Seniors
Entraîneur Seniors féminines	Entraîneur Seniors féminines
Président, Vice-président	à l'identique
Directeur sportif, Responsable technique	à l'identique
Recruteur	Recrutement
Préparateur physique	à l'identique
Responsable des jeunes	à l'identique
Secrétaire	Secrétariat du club
Centre de formation, Responsable de la formation · Formation	Responsable formation
Ce qui perd l'information : Responsable de catégorie · U18 devient « Contact du club » — le U18 est perdu. Écrire Entraîneur U18 à la place. Même chose pour Responsable administratif, salarié, Personne de contact, Responsable de commission, Webmaster, Kiné : tous deviennent « Contact du club ».

Règle simple : quand la personne encadre une équipe, écrire Entraîneur suivi de la catégorie. Les formulations administratives perdent la catégorie.

Toutes les catégories sont acceptées
Depuis le 2026-12-10, aucune catégorie d'âge n'écarte un contact. L'école de foot est une catégorie de la page club au même titre que les autres : un Entraîneur U11 ou un Responsable école de foot se valide et se publie comme un Entraîneur U17.

Les catégories U6 à U13 apparaissent sur le site sous la pilule École de foot.

Ce qui sera refusé malgré un « oui »
Ces lignes reviennent avec leur motif, elles ne sont pas publiées :

Fonction sans lien avec le recrutement : Trésorier, Billetterie, Boutique, Partenariats, Communication, Arbitre. Mieux vaut mettre non directement.
Numéro fixe : seuls les mobiles sont publiés. En France, un numéro commençant par 01 à 05 est écarté.
Coordonnée déjà publiée sur une autre fiche. C'est fréquent quand un club existe en double dans la base (par exemple sc-bastia et sc-bastia-furiani) : la première fiche garde l'adresse, la seconde est refusée.
Valeur illisible : un e-mail sans @, un numéro incomplet.
Format du fichier
Encodage UTF-8. L'export de NextMoov porte une marque d'ordre Unicode en tête ; la conserver évite les accents cassés dans Excel.
Séparateur point-virgule. La virgule et la tabulation sont acceptées à la lecture, mais le point-virgule est le format natif.
Guillemets autour de chaque cellule.
Les numéros gardent leurs espaces : 06 46 20 11 86, pas 0646201186. Une apostrophe en tête ('+33...) est retirée automatiquement à la lecture, elle ne gêne pas.
20 Mo au maximum par fichier. Un export complet de la file « Pas encore relus » pèse environ 11 Mo pour 32 000 lignes.
Interdits
Ne pas ajouter de lignes : elles seront ignorées.
Ne pas inventer ni régénérer de référence.
Ne pas supprimer la colonne Référence ni la colonne Valider.
Ne pas trier d'une façon qui désolidarise la référence de sa ligne.
Ne pas remplir Valider avec autre chose qu'une valeur de la liste ci-dessus.