# Chapitre 5

## SPRINT 3 : ADMINISTRATION DE LA PLATEFORME ET SYSTÈME D'ASSISTANCE INTELLIGENT

## 5.1 Introduction

Le troisième sprint de notre projet de fin d'études se concentre sur la mise en place du cœur opérationnel de la plateforme **VoiceScore**, en regroupant deux ensembles fonctionnels étroitement liés : l'administration web et le système d'assistance intelligent. Ces fonctionnalités sont essentielles pour assurer le pilotage quotidien de la plateforme et offrir aux utilisateurs un accompagnement efficace dans la résolution de leurs demandes.

Le rapprochement de ces deux ensembles dans un même sprint se justifie par leur complémentarité fonctionnelle. L'administration définit le cadre d'usage de la plateforme et organise l'ensemble des comptes, tandis que le système d'assistance s'appuie sur une base de connaissances, un agent conversationnel et un module de tickets pour automatiser et capitaliser la prise en charge des demandes. Dans ce chapitre, nous détaillerons la planification, l'analyse des besoins, ainsi que la conception des diagrammes UML et des maquettes pour les pages d'administration et d'assistance intelligente.

## 5.2 Backlog du sprint 3

Le tableau ci-dessous décrit le backlog du sprint 3 :

**Tab. 5.0 : Backlog du sprint 3**

| ID | Thème | User Story | Priorité |
| --- | --- | --- | --- |
| 1 | Tableau de bord administrateur | En tant qu'administrateur, je veux consulter un tableau de bord global afin d'avoir une vue rapide sur l'activité de la plateforme. | Haute |
| 2 | Liste des utilisateurs | En tant qu'administrateur, je veux consulter la liste des utilisateurs afin de suivre les comptes existants. | Haute |
| 3 | Recherche d'un utilisateur | En tant qu'administrateur, je veux rechercher un utilisateur par nom, email ou CIN afin de le retrouver rapidement. | Moyenne |
| 4 | Création de compte | En tant qu'administrateur, je veux créer un compte utilisateur afin d'ajouter un téléopérateur ou un client. | Haute |
| 5 | Détail d'un utilisateur | En tant qu'administrateur, je veux consulter le détail d'un utilisateur afin de vérifier ses informations et son historique vocal. | Haute |
| 6 | Modification d'un compte | En tant qu'administrateur, je veux modifier les informations d'un utilisateur afin de garder des données à jour. | Haute |
| 7 | Suppression d'un compte | En tant qu'administrateur, je veux supprimer un compte utilisateur afin de retirer les profils inutiles. | Moyenne |
| 8 | Gestion du personnel interne | En tant qu'administrateur, je veux gérer les comptes administrateurs et managers afin d'organiser le personnel interne. | Haute |
| 9 | Consultation des enregistrements | En tant qu'administrateur, je veux consulter les enregistrements vocaux afin de vérifier l'activité des téléopérateurs. | Haute |
| 10 | Statistiques globales | En tant qu'administrateur, je veux consulter les statistiques de la plateforme afin de suivre la performance globale. | Haute |
| 11 | Historique des actions | En tant qu'administrateur, je veux consulter l'historique des actions afin de tracer les opérations importantes. | Moyenne |
| 12 | Ajout de connaissances | En tant qu'administrateur ou manager, je veux ajouter des documents afin d'alimenter la base de connaissances. | Haute |
| 13 | Import de fichiers | En tant que manager, je veux importer un fichier Excel, CSV, PDF ou JSON afin d'ajouter rapidement des informations. | Haute |
| 14 | Saisie manuelle | En tant que manager, je veux saisir des entrées manuellement afin de compléter la base. | Moyenne |
| 15 | Texte général collé | En tant que manager, je veux coller un texte général afin de créer plusieurs chunks de connaissance. | Moyenne |
| 16 | Consultation des documents | En tant que responsable, je veux consulter les documents importés afin de vérifier la base. | Haute |
| 17 | Suppression de connaissances | En tant qu'administrateur, je veux supprimer des documents ou des chunks afin de nettoyer la base. | Moyenne |
| 18 | Consultation des tickets | En tant que manager, je veux consulter les tickets afin de suivre les demandes ouvertes. | Haute |
| 19 | Assignation d'un ticket | En tant que manager, je veux assigner un ticket à un téléopérateur afin de le faire traiter. | Haute |
| 20 | Capitalisation d'une solution | En tant que manager, je veux transformer une solution de ticket en connaissance afin d'enrichir la base. | Haute |
| 21 | Conversation avec l'agent | En tant qu'utilisateur, je veux discuter avec un agent intelligent afin d'obtenir une réponse rapide. | Haute |
| 22 | Recherche contextuelle | En tant que système, je veux retrouver les chunks pertinents afin d'aider l'agent à répondre. | Haute |
| 23 | Historique de conversation | En tant que téléopérateur, je veux retrouver mon historique de conversation afin de garder le contexte. | Moyenne |
| 24 | Ouverture d'un ticket depuis l'agent | En tant qu'utilisateur, je veux ouvrir un ticket depuis l'agent lorsque ma demande n'est pas résolue. | Haute |

## 5.3 Analyse

Cette partie du document présente une analyse approfondie des besoins liés à l'administration de la plateforme et à l'assistance intelligente des utilisateurs. L'étude menée a permis de distinguer deux périmètres fonctionnels complémentaires : l'espace dédié à l'administrateur et au personnel interne, conçu comme un véritable poste de pilotage permettant de gérer les comptes, de superviser l'activité et de tracer les opérations significatives ; et l'espace d'assistance, qui s'appuie sur une base de connaissances structurée, un agent conversationnel et un module de tickets pour automatiser le traitement des demandes simples et organiser la prise en charge humaine des cas plus complexes. Tout d'abord, nous présenterons un diagramme des cas d'utilisation pour mieux comprendre les différentes actions que chaque acteur peut effectuer dans le système. Ensuite, nous fournirons une description textuelle détaillée des cas d'utilisation associés. Pour illustrer ces interactions, nous inclurons par la suite des diagrammes de séquence dans la section de conception, en distinguant les cas principaux et les cas inclus chargés des sous-processus communs.

### 5.3.1 Diagramme des cas d'utilisation sprint 3

Le diagramme suivant représente les cas d'utilisation des modules d'administration et d'assistance intelligente. Quatre acteurs sont identifiés — administrateur, manager, téléopérateur et client — autour de cinq cas principaux. Trois cas inclus (`<<include>>`) viennent enrichir certains scénarios en modélisant des sous-processus partagés : la consultation d'enregistrement, la visualisation des statistiques et l'ouverture d'un ticket depuis l'agent.

```mermaid
flowchart LR
    Admin(["Administrateur"])
    Manager(["Manager"])
    Teleop(["Téléopérateur"])
    Client(["Client"])

    subgraph Plateforme["Plateforme"]
        UC1(("Gérer les comptes & profils"))
        UC2(("Superviser la plateforme"))
        UC3(("Alimenter la base de connaissances"))
        UC4(("Gérer les tickets"))
        UC5(("Consulter l'agent intelligent"))

        Inc1(("Consulter l'enregistrement"))
        Inc2(("Voir les statistiques"))
        Inc3(("Ouvrir des tickets"))
    end

    Admin --- UC1
    Admin --- UC2
    Admin --- UC3
    Manager --- UC3
    Manager --- UC4
    Teleop --- UC5
    Client --- UC5

    UC2 -.->|<<include>>| Inc1
    UC2 -.->|<<include>>| Inc2
    UC5 -.->|<<include>>| Inc3
```

**Fig. 5.1 : Diagramme des cas d'utilisation sprint 3**

### 5.3.2 Description textuelle des cas d'utilisation

**Description textuelle du cas d'utilisation « Gérer les comptes & profils »**

**Tab. 5.1 : Description textuelle du cas d'utilisation « Gérer les comptes & profils »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Gérer les comptes & profils |
| Acteur | Administrateur |
| Résumé | L'administrateur crée, consulte, modifie ou supprime les comptes des utilisateurs (téléopérateurs et clients) ainsi que ceux du personnel interne (administrateurs et managers). |
| Pré-condition | L'administrateur est authentifié et dispose des droits de gestion. |
| Scénario nominal | 1. L'administrateur ouvre la page de gestion des utilisateurs.<br>2. Le système affiche la liste paginée des comptes.<br>3. L'administrateur recherche un compte ou clique sur « Ajouter ».<br>4. Pour une création, il saisit les informations puis valide.<br>5. Le système vérifie l'unicité de l'email et sécurise le mot de passe.<br>6. Le compte est persisté en base.<br>7. L'action est tracée dans l'historique d'utilisation.<br>8. L'administrateur peut également modifier ou supprimer un compte existant. |
| Enchaînements alternatifs | Si l'email existe déjà, la création est refusée. Un administrateur ne peut pas supprimer son propre compte. |
| Post conditions | Les comptes et profils sont à jour dans la base de données. |

**Description textuelle du cas d'utilisation « Superviser la plateforme »**

**Tab. 5.2 : Description textuelle du cas d'utilisation « Superviser la plateforme »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Superviser la plateforme |
| Acteur | Administrateur |
| Résumé | L'administrateur dispose d'une vue d'ensemble de la plateforme. Ce cas inclut la consultation des enregistrements vocaux et la visualisation des statistiques globales. |
| Pré-condition | L'administrateur est authentifié. |
| Scénario nominal | 1. L'administrateur ouvre le tableau de bord d'administration.<br>2. Le système exécute le cas inclus « Voir les statistiques ».<br>3. Le système affiche les indicateurs : nombre d'utilisateurs, nombre d'analyses, nombre d'échantillons et score moyen.<br>4. L'administrateur peut ensuite ouvrir un enregistrement vocal d'un téléopérateur, ce qui déclenche le cas inclus « Consulter l'enregistrement ». |
| Enchaînements alternatifs | Si aucune donnée n'est disponible, un état vide est affiché. |
| Post conditions | L'administrateur dispose d'une vision agrégée et détaillée de l'activité de la plateforme. |

**Description textuelle du cas d'utilisation inclus « Consulter l'enregistrement »**

**Tab. 5.3 : Description textuelle du cas d'utilisation inclus « Consulter l'enregistrement »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Consulter l'enregistrement |
| Acteur | Système (déclenché par « Superviser la plateforme ») |
| Résumé | Le système charge un enregistrement vocal et son analyse associée afin de les présenter à l'administrateur. |
| Pré-condition | Un échantillon vocal et son analyse existent en base. |
| Scénario nominal | 1. Le système reçoit la demande de consultation d'un enregistrement.<br>2. Il charge l'échantillon vocal et l'analyse associée.<br>3. Le fichier audio est servi depuis le stockage local.<br>4. Le système retourne les métadonnées, la transcription et les scores.<br>5. Le frontend lit l'audio et affiche les détails. |
| Enchaînements alternatifs | Si l'analyse est manquante, seul l'audio brut est restitué. |
| Post conditions | L'administrateur peut écouter et analyser un enregistrement spécifique. |

**Description textuelle du cas d'utilisation inclus « Voir les statistiques »**

**Tab. 5.4 : Description textuelle du cas d'utilisation inclus « Voir les statistiques »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Voir les statistiques |
| Acteur | Système (déclenché par « Superviser la plateforme ») |
| Résumé | Le système agrège les indicateurs clés de la plateforme et les fournit à l'interface d'administration. |
| Pré-condition | La base de données contient des utilisateurs et/ou des analyses. |
| Scénario nominal | 1. Le système reçoit la demande du tableau de bord.<br>2. Il compte les utilisateurs, les analyses et les échantillons.<br>3. Il calcule le score moyen global.<br>4. Il charge les dernières analyses pour l'activité récente.<br>5. Il retourne le tout au frontend. |
| Enchaînements alternatifs | Si une métrique est nulle, elle est retournée à zéro. |
| Post conditions | Les indicateurs sont affichés à l'écran. |

**Description textuelle du cas d'utilisation « Alimenter la base de connaissances »**

**Tab. 5.5 : Description textuelle du cas d'utilisation « Alimenter la base de connaissances »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Alimenter la base de connaissances |
| Acteurs | Administrateur, Manager |
| Résumé | L'acteur ajoute des informations dans la base afin d'améliorer les réponses de l'agent. |
| Pré-condition | L'acteur est authentifié avec un rôle autorisé (administrateur ou manager). |
| Scénario nominal | 1. L'acteur ouvre la page de gestion des connaissances.<br>2. Il choisit un mode d'ajout : fichier (Excel, CSV, PDF, JSON), texte collé ou saisie manuelle.<br>3. Le système analyse le contenu et extrait les entrées exploitables.<br>4. Un document de connaissance est créé en base.<br>5. Les chunks associés sont générés.<br>6. Les embeddings sont calculés en arrière-plan si possible.<br>7. La liste des documents est mise à jour. |
| Enchaînements alternatifs | Si le format n'est pas supporté ou si le contenu est vide, l'import est refusé. |
| Post conditions | Les nouvelles connaissances sont disponibles pour la recherche RAG. |

**Description textuelle du cas d'utilisation « Gérer les tickets »**

**Tab. 5.6 : Description textuelle du cas d'utilisation « Gérer les tickets »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Gérer les tickets |
| Acteur | Manager |
| Résumé | Le manager consulte, assigne, suit et clôture les tickets ouverts par les utilisateurs. Il peut transformer une solution en connaissance. |
| Pré-condition | Le manager est authentifié et au moins un ticket existe en base. |
| Scénario nominal | 1. Le manager ouvre la page de gestion des tickets.<br>2. Le système charge la liste filtrée selon les critères (statut, priorité, recherche).<br>3. Le manager sélectionne un ticket et l'assigne à un téléopérateur.<br>4. Le téléopérateur traite puis résout le ticket.<br>5. Le manager peut transformer la solution validée en chunk de connaissance.<br>6. Le ticket passe au statut résolu et référence le document de connaissance créé. |
| Enchaînements alternatifs | Si aucun téléopérateur n'est disponible, le ticket reste ouvert. Si la solution est vide, la capitalisation est refusée. |
| Post conditions | Le ticket est traité et, le cas échéant, sa solution est capitalisée. |

**Description textuelle du cas d'utilisation « Consulter l'agent intelligent »**

**Tab. 5.7 : Description textuelle du cas d'utilisation « Consulter l'agent intelligent »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Consulter l'agent intelligent |
| Acteurs | Téléopérateur, Client |
| Résumé | L'utilisateur pose une question à l'agent et reçoit une réponse construite à partir des connaissances pertinentes. Le cas inclut la possibilité d'ouvrir un ticket si la réponse ne suffit pas. |
| Pré-condition | L'utilisateur est authentifié et l'interface agent est accessible. |
| Scénario nominal | 1. L'utilisateur saisit un message dans l'interface de l'agent.<br>2. Le frontend transmet le message et l'historique récent au backend.<br>3. Le service RAG sélectionne les chunks pertinents.<br>4. Le service Agent construit le contexte et génère la réponse.<br>5. La conversation est enregistrée si le profil le permet.<br>6. Le frontend affiche la réponse, les sources et la qualité du match.<br>7. Si la réponse est jugée insuffisante, l'utilisateur déclenche le cas inclus « Ouvrir des tickets ». |
| Enchaînements alternatifs | Si aucune connaissance pertinente n'est trouvée, l'agent recommande l'ouverture d'un ticket. Si le message est vide, la requête est refusée. |
| Post conditions | L'utilisateur dispose d'une réponse contextualisée, et le cas échéant, d'un ticket associé. |

**Description textuelle du cas d'utilisation inclus « Ouvrir des tickets »**

**Tab. 5.8 : Description textuelle du cas d'utilisation inclus « Ouvrir des tickets »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Ouvrir des tickets |
| Acteurs | Téléopérateur, Client (déclenché depuis « Consulter l'agent intelligent ») |
| Résumé | L'utilisateur ouvre un ticket directement depuis l'interface de l'agent lorsque la réponse automatique n'a pas résolu son problème. |
| Pré-condition | L'utilisateur dispose d'une conversation active avec l'agent. |
| Scénario nominal | 1. L'utilisateur clique sur « Créer un ticket » depuis l'agent.<br>2. Le frontend prépare le titre, le problème, l'historique de conversation et la dernière réponse de l'agent.<br>3. Le backend crée un ticket avec le statut ouvert.<br>4. Une trace est ajoutée dans l'historique d'utilisation.<br>5. Le ticket devient visible côté staff pour assignation. |
| Enchaînements alternatifs | Si le problème est vide, la création est refusée. |
| Post conditions | Un ticket ouvert est enregistré et attend une prise en charge. |

## 5.4 Conception

Dans cette section, nous présentons les différents diagrammes de séquence détaillés utilisés lors du troisième sprint. Chaque cas d'utilisation est représenté par un diagramme qui décrit les interactions entre les acteurs, l'interface React, les routes du backend FastAPI et la base de données PostgreSQL, en explicitant les enchaînements alternatifs et les sous-processus inclus.

**Diagramme de séquence « Gérer les comptes & profils »**

Ce diagramme de séquence décrit le processus de gestion des comptes et des profils par l'administrateur dans le système.

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder à la gestion des comptes
    View->>Controller: 2 : Demander la liste des comptes
    Controller->>Model: 3 : Charger les comptes
    Model->>DB: 4 : SELECT comptes
    DB-->>Model: 5 : Liste des comptes
    Model-->>Controller: 6 : Données
    Controller-->>View: 7 : Liste préparée
    View-->>Admin: 8 : Afficher la liste

    opt Ajouter un compte
        Admin->>View: 9 : Saisir les informations du compte
        View->>Controller: 10 : Envoyer les données
        Controller->>Model: 11 : Valider et créer
        alt Données invalides
            Model-->>Controller: 12 : Erreur
            Controller-->>View: 13 : Message d'erreur
            View-->>Admin: 14 : Afficher l'erreur
        else Données valides
            Model->>DB: 15 : INSERT compte
            DB-->>Model: 16 : Confirmation
            Model-->>Controller: 17 : Compte créé
            Controller-->>View: 18 : Succès
            View-->>Admin: 19 : Compte ajouté
        end
    end

    opt Modifier un compte
        Admin->>View: 20 : Sélectionner et modifier
        View->>Controller: 21 : Envoyer les modifications
        Controller->>Model: 22 : Valider et mettre à jour
        Model->>DB: 23 : UPDATE compte
        DB-->>Model: 24 : Confirmation
        Model-->>Controller: 25 : Mise à jour effectuée
        Controller-->>View: 26 : Succès
        View-->>Admin: 27 : Compte mis à jour
    end

    opt Supprimer un compte
        Admin->>View: 28 : Sélectionner et supprimer
        View->>Controller: 29 : Envoyer la suppression
        Controller->>Model: 30 : Valider et supprimer
        Model->>DB: 31 : DELETE compte
        DB-->>Model: 32 : Confirmation
        Model-->>Controller: 33 : Suppression effectuée
        Controller-->>View: 34 : Succès
        View-->>Admin: 35 : Compte supprimé
    end
```

**Fig. 5.2 : Diagramme de séquence « Gérer les comptes & profils »**

**Diagramme de séquence « Superviser la plateforme »**

Ce diagramme de séquence décrit le processus de supervision globale de la plateforme par l'administrateur, en mobilisant les cas inclus « Voir les statistiques » et « Consulter l'enregistrement ».

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder au tableau de bord
    View->>Controller: 2 : Demander la supervision

    Note over Controller,DB: ref : Voir les statistiques

    Controller->>Model: 3 : Charger les statistiques
    Model->>DB: 4 : SELECT indicateurs
    DB-->>Model: 5 : Données agrégées
    Model-->>Controller: 6 : Statistiques
    Controller-->>View: 7 : Indicateurs préparés
    View-->>Admin: 8 : Afficher les statistiques

    opt Consulter un enregistrement
        Admin->>View: 9 : Sélectionner un enregistrement
        Note over Controller,DB: ref : Consulter l'enregistrement
        View->>Controller: 10 : Demander l'enregistrement
        Controller->>Model: 11 : Charger l'enregistrement
        Model->>DB: 12 : SELECT enregistrement + analyse
        DB-->>Model: 13 : Données
        Model-->>Controller: 14 : Enregistrement
        Controller-->>View: 15 : Données préparées
        View-->>Admin: 16 : Lecture audio et détails
    end
```

**Fig. 5.3 : Diagramme de séquence « Superviser la plateforme »**

**Diagramme de séquence « Consulter l'enregistrement » (cas inclus)**

Ce diagramme de séquence décrit le sous-processus de consultation d'un enregistrement vocal et de son analyse associée, déclenché par le cas « Superviser la plateforme ».

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Sélectionner un enregistrement
    View->>Controller: 2 : Demander l'enregistrement
    Controller->>Model: 3 : Charger l'enregistrement
    Model->>DB: 4 : SELECT enregistrement + analyse
    alt Enregistrement introuvable
        DB-->>Model: 5 : Aucun résultat
        Model-->>Controller: 6 : Erreur
        Controller-->>View: 7 : Message d'erreur
        View-->>Admin: 8 : Afficher l'erreur
    else Enregistrement trouvé
        DB-->>Model: 5 : Données complètes
        Model-->>Controller: 6 : Enregistrement
        Controller-->>View: 7 : Données préparées
        View-->>Admin: 8 : Lecture audio et détails
    end
```

**Fig. 5.4 : Diagramme de séquence « Consulter l'enregistrement » (cas inclus)**

**Diagramme de séquence « Voir les statistiques » (cas inclus)**

Ce diagramme de séquence décrit le sous-processus d'agrégation des indicateurs clés de la plateforme et de leur restitution à l'interface d'administration.

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder aux statistiques
    View->>Controller: 2 : Demander les indicateurs
    Controller->>Model: 3 : Calculer les statistiques
    Model->>DB: 4 : Compter et agréger
    DB-->>Model: 5 : Données agrégées
    Model-->>Controller: 6 : Statistiques
    Controller-->>View: 7 : Indicateurs préparés
    View-->>Admin: 8 : Afficher les statistiques
```

**Fig. 5.5 : Diagramme de séquence « Voir les statistiques » (cas inclus)**

**Diagramme de séquence « Alimenter la base de connaissances »**

Ce diagramme de séquence décrit le processus d'enrichissement de la base de connaissances par l'administrateur ou le manager, à partir de fichiers ou de contenus saisis.

```mermaid
sequenceDiagram
    actor Staff as :Admin / Manager
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Staff,DB: ref : Authentification

    Staff->>View: 1 : Accéder à la base de connaissances
    View-->>Staff: 2 : Afficher les modes d'ajout
    Staff->>View: 3 : Saisir ou téléverser le contenu
    View->>Controller: 4 : Envoyer le contenu
    Controller->>Model: 5 : Valider et préparer le contenu
    alt Contenu invalide
        Model-->>Controller: 6 : Erreur
        Controller-->>View: 7 : Message d'erreur
        View-->>Staff: 8 : Afficher l'erreur
    else Contenu valide
        Model->>DB: 6 : INSERT document et chunks
        DB-->>Model: 7 : Confirmation
        Model-->>Controller: 8 : Document créé
        Controller-->>View: 9 : Succès
        View-->>Staff: 10 : Connaissance ajoutée
    end
```

**Fig. 5.6 : Diagramme de séquence « Alimenter la base de connaissances »**

**Diagramme de séquence « Gérer les tickets »**

Ce diagramme de séquence décrit le processus de prise en charge des tickets par le manager, depuis l'assignation à un téléopérateur jusqu'à la capitalisation d'une solution validée.

```mermaid
sequenceDiagram
    actor Manager as :Manager
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Manager,DB: ref : Authentification

    Manager->>View: 1 : Accéder à la liste des tickets
    View->>Controller: 2 : Demander les tickets
    Controller->>Model: 3 : Charger les tickets
    Model->>DB: 4 : SELECT tickets
    DB-->>Model: 5 : Liste des tickets
    Model-->>Controller: 6 : Données
    Controller-->>View: 7 : Liste préparée
    View-->>Manager: 8 : Afficher les tickets

    opt Assigner un ticket
        Manager->>View: 9 : Sélectionner et assigner
        View->>Controller: 10 : Envoyer l'assignation
        Controller->>Model: 11 : Mettre à jour le ticket
        Model->>DB: 12 : UPDATE ticket (assigné)
        DB-->>Model: 13 : Confirmation
        Model-->>Controller: 14 : Mise à jour effectuée
        Controller-->>View: 15 : Succès
        View-->>Manager: 16 : Ticket assigné
    end

    opt Capitaliser une solution
        Manager->>View: 17 : Valider et capitaliser la solution
        View->>Controller: 18 : Envoyer la capitalisation
        Controller->>Model: 19 : Créer la connaissance et clôturer
        Model->>DB: 20 : INSERT document et chunk
        Model->>DB: 21 : UPDATE ticket (résolu)
        DB-->>Model: 22 : Confirmation
        Model-->>Controller: 23 : Capitalisation effectuée
        Controller-->>View: 24 : Succès
        View-->>Manager: 25 : Ticket résolu et capitalisé
    end
```

**Fig. 5.7 : Diagramme de séquence « Gérer les tickets »**

**Diagramme de séquence « Consulter l'agent intelligent »**

Ce diagramme de séquence décrit le processus d'interaction de l'utilisateur avec l'agent conversationnel, depuis la formulation d'une question jusqu'à l'enregistrement de la conversation.

```mermaid
sequenceDiagram
    actor User as :Téléopérateur / Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over User,DB: ref : Authentification

    User->>View: 1 : Accéder à l'agent intelligent
    View-->>User: 2 : Afficher l'interface de conversation
    User->>View: 3 : Saisir un message
    View->>Controller: 4 : Envoyer le message
    Controller->>Model: 5 : Rechercher la connaissance et générer la réponse
    Model->>DB: 6 : SELECT chunks pertinents
    DB-->>Model: 7 : Chunks et sources
    Model-->>Controller: 8 : Réponse construite
    Controller->>Model: 9 : Enregistrer la conversation
    Model->>DB: 10 : INSERT messages
    DB-->>Model: 11 : Confirmation
    Controller-->>View: 12 : Réponse et sources
    View-->>User: 13 : Afficher la réponse

    opt Réponse insuffisante
        Note over User,DB: ref : Ouvrir des tickets
    end
```

**Fig. 5.8 : Diagramme de séquence « Consulter l'agent intelligent »**

**Diagramme de séquence « Ouvrir des tickets » (cas inclus)**

Ce diagramme de séquence décrit le sous-processus de création d'un ticket directement depuis l'interface de l'agent, lorsque la réponse automatique n'a pas résolu la demande.

```mermaid
sequenceDiagram
    actor User as :Téléopérateur / Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over User,DB: ref : Authentification

    User->>View: 1 : Cliquer sur "Créer un ticket"
    View-->>User: 2 : Afficher le formulaire pré-rempli
    User->>View: 3 : Confirmer la création
    View->>Controller: 4 : Envoyer la demande de ticket
    Controller->>Model: 5 : Valider et créer le ticket
    alt Problème vide
        Model-->>Controller: 6 : Erreur
        Controller-->>View: 7 : Message d'erreur
        View-->>User: 8 : Afficher l'erreur
    else Données valides
        Model->>DB: 6 : INSERT ticket
        DB-->>Model: 7 : Confirmation
        Model-->>Controller: 8 : Ticket créé
        Controller-->>View: 9 : Succès
        View-->>User: 10 : Ticket ouvert
    end
```

**Fig. 5.9 : Diagramme de séquence « Ouvrir des tickets » (cas inclus)**

## 5.5 Diagramme de classes sprint 3

Le diagramme de classes du sprint regroupe les principales entités et composants manipulés par les modules d'administration et d'assistance intelligente. Il modélise les pages frontend React, les routers et services FastAPI ainsi que les entités persistées en base PostgreSQL, en explicitant les relations qu'entretiennent ces classes au sein de la plateforme.

```mermaid
classDiagram
    class AdminDashboard {
        object stats
        list recordings
        loadDashboard()
        loadRecording()
    }

    class AdminUsersPage {
        list users
        string search
        load()
        handleCreate()
        handleUpdate()
        handleDelete()
    }

    class AdminUserDetailPage {
        UUID id
        object user
        list analyses
        loadUser()
        loadAnalyses()
    }

    class AdminStaffPage {
        list admins
        list managers
        loadAll()
        handleCreateAdmin()
        handleCreateManager()
    }

    class KnowledgePage {
        list documents
        uploadFile()
        pasteKnowledge()
        addManualEntries()
        deleteDocument()
    }

    class ManagerTicketsPage {
        list tickets
        list engineers
        listTickets()
        assignTicket()
        capitalize()
    }

    class AgentPage {
        list messages
        sendMessage()
        createTicket()
    }

    class AdminRouter {
        get_dashboard()
        list_users()
        create_user()
        update_user()
        delete_user()
        get_recording()
    }

    class RagRouter {
        upload_knowledge_file()
        paste_knowledge()
        manual_entry()
        list_documents()
        resolve_knowledge_ticket()
    }

    class TicketRouter {
        list_tickets()
        assign_ticket()
        create_from_agent()
    }

    class AgentRouter {
        agent_chat()
        get_chat_history()
    }

    class AuthGuard {
        get_current_admin()
        get_current_user()
        verify_token()
    }

    class RagService {
        embed_text()
        retrieve_top_k_for_agent()
        keyword_match_details()
    }

    class AgentService {
        build_knowledge_block()
        get_agent_reply()
    }

    class StatsService {
        compute_dashboard_metrics()
    }

    class Admin {
        UUID id
        string first_name
        string last_name
        string email
        text password_hash
        string role
    }

    class User {
        UUID id
        string first_name
        string last_name
        string email
        text password_hash
        string role
    }

    class VoiceSample {
        UUID id
        UUID user_id
        string filename
        datetime uploaded_at
    }

    class VoiceAnalysis {
        UUID id
        UUID user_id
        UUID sample_id
        text transcription
        float overall_score
    }

    class KnowledgeDocument {
        UUID id
        UUID admin_id
        string title
        string source_type
        string knowledge_kind
    }

    class KnowledgeChunk {
        UUID id
        UUID document_id
        string chunk_kind
        text problem
        text solution
        json embedding
    }

    class AgentChatSession {
        UUID id
        UUID user_id
        string role
        text content
        json sources
    }

    class KnowledgeTicket {
        UUID id
        UUID user_id
        UUID assigned_engineer_id
        string status
        string priority
        text problem
        text resolution_solution
        UUID knowledge_document_id
    }

    class UsageHistory {
        UUID id
        UUID user_id
        UUID admin_id
        string action
        json details
    }

    AdminDashboard --> AdminRouter
    AdminUsersPage --> AdminRouter
    AdminUserDetailPage --> AdminRouter
    AdminStaffPage --> AdminRouter
    KnowledgePage --> RagRouter
    ManagerTicketsPage --> TicketRouter
    ManagerTicketsPage --> RagRouter
    AgentPage --> AgentRouter
    AgentPage --> TicketRouter
    AdminRouter --> AuthGuard
    AdminRouter --> StatsService
    RagRouter --> RagService
    AgentRouter --> RagService
    AgentRouter --> AgentService
    User "1" --> "*" VoiceSample
    User "1" --> "*" VoiceAnalysis
    VoiceSample "1" --> "0..1" VoiceAnalysis
    KnowledgeDocument "1" --> "*" KnowledgeChunk
    KnowledgeTicket --> KnowledgeDocument
    Admin "1" --> "*" UsageHistory
    User "0..1" --> "*" UsageHistory
```

**Fig. 5.10 : Diagramme de classes sprint 3**

## 5.6 Réalisation

Cette section est consacrée à la présentation du travail effectué au moyen de captures d'écran issues de la plateforme **VoiceScore**.

**Interface « Gestion des comptes et profils »**

Cette interface centralise l'ensemble des opérations relatives aux comptes utilisateurs et au personnel interne. Elle propose une vue tabulaire enrichie d'un mécanisme de recherche en temps réel, permettant à l'administrateur de localiser rapidement un profil selon plusieurs critères. La création d'un compte s'effectue à travers un formulaire structuré qui distingue les profils orientés analyse vocale de ceux destinés à l'usage de l'agent, et la consultation détaillée rassemble dans une vue unique les informations personnelles, le rôle fonctionnel et l'historique d'activité de chaque utilisateur.

**Fig. 5.11 : Interface « Gestion des comptes et profils »**

**Interface « Tableau de bord et supervision »**

Cette interface offre à l'administrateur une lecture synthétique de l'état de la plateforme à travers un ensemble d'indicateurs clés : volumétrie des utilisateurs, des analyses et des échantillons audio, ainsi que le score moyen observé. Depuis cette même interface, l'administrateur peut accéder au détail d'un enregistrement vocal, écouter l'audio, consulter la transcription et examiner les scores produits par l'analyse, ce qui lui permet d'exercer un contrôle qualitatif sur l'activité des téléopérateurs.

**Fig. 5.12 : Interface « Tableau de bord et supervision »**

**Interface « Base de connaissances »**

Cette interface est destinée aux administrateurs et aux managers chargés d'alimenter la base de connaissances de la plateforme. Elle propose plusieurs voies d'enrichissement — import de fichiers structurés, texte collé ou saisie manuelle — afin de s'adapter à la diversité des sources documentaires rencontrées. Une fois le contenu déposé, le système le découpe en unités exploitables par le moteur de recherche, et la page offre une vue d'ensemble permettant de parcourir, vérifier et, si nécessaire, supprimer les documents devenus obsolètes.

**Fig. 5.13 : Interface « Base de connaissances »**

**Interface « Gestion des tickets »**

Cette interface centralise les demandes nécessitant une intervention humaine. Elle offre aux managers les outils nécessaires pour filtrer, rechercher, assigner et faire évoluer chaque ticket selon son cycle de vie. La résolution d'un ticket peut donner lieu à une opération de capitalisation, par laquelle la solution validée est réintégrée dans la base de connaissances afin de bénéficier aux demandes ultérieures, matérialisant ainsi la boucle d'amélioration continue du système d'assistance.

**Fig. 5.14 : Interface « Gestion des tickets »**

**Interface « Agent intelligent »**

Cette interface prend la forme d'une conversation textuelle structurée. L'utilisateur formule sa demande en langage naturel et reçoit, en retour, une réponse contextualisée enrichie de ses sources, ce qui favorise la confiance dans le résultat produit. La conservation de l'historique permet de maintenir le fil des échanges, et un canal vocal complémentaire élargit l'accessibilité de l'agent. Lorsqu'une réponse ne suffit pas à résoudre la demande, l'utilisateur peut, directement depuis l'interface, déclencher la création d'un ticket pré-rempli, garantissant ainsi une transition fluide vers la prise en charge humaine.

**Fig. 5.15 : Interface « Agent intelligent »**

## 5.7 Conclusion

Ce chapitre a mis en lumière le troisième sprint du projet, se concentrant sur l'administration de la plateforme **VoiceScore** et la mise en place de son système d'assistance intelligent. À travers l'analyse des besoins, la conception des cinq cas d'utilisation principaux et des trois cas inclus, les diagrammes de séquence associés, le diagramme de classes consolidé ainsi que la présentation des interfaces utilisateur, nous avons jeté les bases solides du fonctionnement opérationnel de la solution.

Ce sprint joue un rôle structurant pour la suite du projet, car il articule la gouvernance de la plateforme avec l'accompagnement quotidien des utilisateurs. L'administrateur définit les comptes, alimente la base de connaissances et supervise l'activité ; le manager pilote les tickets et capitalise les solutions ; le téléopérateur et le client mobilisent l'agent intelligent et peuvent ouvrir, le cas échéant, de nouveaux tickets. Cette articulation prépare le chapitre suivant, consacré à l'analyse vocale et à la supervision en temps réel, qui s'appuiera notamment sur les comptes et les rôles définis dans le présent chapitre.
