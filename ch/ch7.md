# Chapitre 7

## SPRINT 5 : MARKETPLACE, CLIENTS ET MESSAGERIE

## 7.1 Introduction

Ce cinquième sprint de notre projet de fin d'études ouvre la plateforme **VoiceScore** à un nouveau public : celui des clients professionnels en recherche d'un téléopérateur adapté à leurs besoins. Là où les sprints précédents ont structuré les usages internes — administration, authentification, analyse vocale, coaching et supervision —, le présent sprint introduit une logique de mise en relation, transformant la plateforme en un véritable espace marketplace.

Cette évolution porte une ambition métier claire : valoriser, auprès des entreprises clientes, les compétences vocales suivies et mesurées par la plateforme. Le client, après authentification, dispose d'un annuaire de téléopérateurs enrichi par les indicateurs vocaux agrégés, d'un agent intelligent capable de l'orienter et d'une messagerie directe lui permettant de prendre contact avec le profil le mieux adapté. Dans ce chapitre, nous détaillerons la planification du sprint, l'analyse des besoins, ainsi que la conception des diagrammes UML et des maquettes pour les pages du marketplace, de l'agent intelligent et de la messagerie.

## 7.2 Backlog du sprint 5

Le tableau ci-dessous décrit le backlog du sprint 5 :

**Tab. 7.0 : Backlog du sprint 5**

| ID | Thème | User Story | Priorité |
| --- | --- | --- | --- |
| 1 | Publication d'une fiche | En tant qu'administrateur, je veux publier la fiche d'un téléopérateur dans le catalogue afin de la rendre visible aux clients. | Haute |
| 2 | Activation de la disponibilité | En tant qu'administrateur, je veux activer ou désactiver la disponibilité d'un téléopérateur afin de contrôler son apparition dans l'annuaire. | Haute |
| 3 | Enrichissement d'une fiche | En tant qu'administrateur, je veux configurer le tarif, la devise, les langues et les spécialités d'une fiche afin d'enrichir le profil public. | Haute |
| 4 | Retrait d'une offre | En tant qu'administrateur, je veux retirer une offre du catalogue afin de la masquer aux clients. | Moyenne |
| 5 | Consultation de l'annuaire | En tant que client authentifié, je veux consulter les téléopérateurs disponibles afin de trouver un profil adapté. | Haute |
| 6 | Recherche d'un téléopérateur | En tant que client, je veux rechercher un téléopérateur par nom, métier ou spécialité afin de gagner du temps. | Moyenne |
| 7 | Filtrage par disponibilité | En tant que client, je veux filtrer les profils selon la disponibilité afin d'adapter ma recherche. | Moyenne |
| 8 | Indicateurs vocaux | En tant que client, je veux visualiser les indicateurs vocaux agrégés d'un téléopérateur afin de mieux évaluer un profil. | Moyenne |
| 9 | Dialogue avec l'agent | En tant que client, je veux dialoguer avec l'agent intelligent afin d'obtenir une assistance immédiate. | Haute |
| 10 | Historique de l'agent | En tant que client, je veux conserver l'historique de mes échanges avec l'agent afin de garder le contexte. | Moyenne |
| 11 | Envoi d'un message | En tant que client, je veux envoyer un message direct à un téléopérateur afin de présenter mon besoin. | Haute |
| 12 | Historique d'une conversation | En tant que client, je veux consulter l'historique d'une conversation afin de retrouver les échanges précédents. | Haute |
| 13 | Liste des discussions | En tant que client, je veux voir mes discussions récentes afin de retrouver rapidement un échange. | Moyenne |
| 14 | Contrôle d'identité | En tant que système, je veux vérifier le jeton d'authentification du client avant toute action sensible. | Haute |

## 7.3 Analyse

La démarche d'analyse menée dans ce sprint vise à articuler deux logiques distinctes mais étroitement complémentaires : celle de l'administrateur, en charge de la qualité et de la visibilité de l'offre proposée aux clients ; et celle du client professionnel, qui souhaite identifier le téléopérateur le plus adapté à son besoin, dialoguer avec un assistant et entrer en contact direct. La réussite du marketplace dépend de l'équilibre entre ces deux logiques, dont la première garantit la pertinence du catalogue et la seconde, la fluidité du parcours utilisateur.

L'étude a permis d'identifier quatre cas d'utilisation principaux et un cas inclus dédié à l'authentification, mobilisés par deux acteurs. Une attention particulière a été portée à la frontière entre données internes et données publiques : les enregistrements et analyses détaillés restent confinés à l'usage interne, tandis que des indicateurs agrégés sont exposés au client afin de l'aider à choisir. Dans la suite, nous présenterons le diagramme des cas d'utilisation, qui synthétise les interactions entre les acteurs et le système, suivi des descriptions textuelles détaillant chaque cas. Ces éléments serviront de référence aux diagrammes de séquence introduits dans la section de conception.

### 7.3.1 Diagramme des cas d'utilisation sprint 5

Le diagramme suivant représente les cas d'utilisation du sprint marketplace. Deux acteurs sont identifiés — administrateur et client — autour de quatre cas principaux. Un cas inclus (`<<include>>`) modélise l'étape d'authentification, mobilisée par les trois cas réservés au client.

```mermaid
flowchart LR
    Admin(["Administrateur"])
    Client(["Client"])

    subgraph Web["Plateforme Web"]
        UC1(("Gérer les offres du catalogue"))
        UC2(("Consulter et rechercher des téléopérateurs"))
        UC3(("Utiliser l'agent intelligent"))
        UC4(("Échanger des messages"))
        Auth(("Authentification"))
    end

    Admin --- UC1
    Client --- UC2
    Client --- UC3
    Client --- UC4

    UC2 -.->|<<include>>| Auth
    UC3 -.->|<<include>>| Auth
    UC4 -.->|<<include>>| Auth
```

**Fig. 7.1 : Diagramme des cas d'utilisation sprint 5**

### 7.3.2 Description textuelle des cas d'utilisation

**Description textuelle du cas d'utilisation « Gérer les offres du catalogue »**

**Tab. 7.1 : Description textuelle du cas d'utilisation « Gérer les offres du catalogue »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Gérer les offres du catalogue |
| Acteur | Administrateur |
| Résumé | L'administrateur publie, modifie, active, désactive ou retire les fiches des téléopérateurs présentées dans le marketplace. |
| Pré-condition | L'administrateur est authentifié et dispose des droits de gestion du catalogue. |
| Scénario nominal | 1. L'administrateur ouvre la page de gestion des offres.<br>2. Le système affiche la liste des fiches existantes.<br>3. L'administrateur choisit un téléopérateur et saisit les informations (tarif, devise, biographie, spécialités, langues).<br>4. Il définit l'état de disponibilité de la fiche.<br>5. Le backend vérifie que l'utilisateur ciblé possède bien le rôle téléopérateur.<br>6. La fiche est créée si elle n'existe pas, ou mise à jour sinon.<br>7. La liste du catalogue est actualisée. |
| Enchaînements alternatifs | Si l'utilisateur n'est pas un téléopérateur, la mise à jour est refusée. L'administrateur peut également retirer une offre en supprimant la fiche ou en désactivant la disponibilité. |
| Post conditions | Le catalogue est à jour et reflète l'offre disponible pour les clients. |

**Description textuelle du cas d'utilisation « Consulter et rechercher des téléopérateurs »**

**Tab. 7.2 : Description textuelle du cas d'utilisation « Consulter et rechercher des téléopérateurs »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Consulter et rechercher des téléopérateurs |
| Acteur | Client |
| Résumé | Le client parcourt l'annuaire des téléopérateurs, filtre les profils selon la disponibilité, recherche par mots-clés et consulte le détail d'une fiche. Ce cas inclut « Authentification ». |
| Pré-condition | Le client possède un compte valide. |
| Scénario nominal | 1. Le client ouvre la page marketplace.<br>2. Le système exécute le cas inclus « Authentification ».<br>3. Le frontend demande la liste des téléopérateurs disponibles.<br>4. Le backend charge les utilisateurs ayant le rôle téléopérateur, leur fiche marketplace et les indicateurs vocaux agrégés.<br>5. Les résultats sont triés selon la note.<br>6. Le frontend affiche les cartes professionnelles.<br>7. Le client peut rechercher un profil, filtrer selon la disponibilité ou ouvrir une fiche détaillée. |
| Enchaînements alternatifs | Si aucun profil n'est disponible, un état vide est affiché. Si la recherche ne retourne aucun résultat, un message est affiché. |
| Post conditions | Le client dispose d'une vue synthétique des profils et peut sélectionner un téléopérateur. |

**Description textuelle du cas d'utilisation « Utiliser l'agent intelligent »**

**Tab. 7.3 : Description textuelle du cas d'utilisation « Utiliser l'agent intelligent »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Utiliser l'agent intelligent |
| Acteur | Client |
| Résumé | Le client interroge l'agent intelligent pour obtenir une assistance immédiate à partir de la base de connaissances. Ce cas inclut « Authentification ». |
| Pré-condition | Le client possède un compte valide et la base de connaissances contient au moins un document. |
| Scénario nominal | 1. Le client ouvre l'interface de l'agent.<br>2. Le système exécute le cas inclus « Authentification ».<br>3. Le client saisit un message.<br>4. Le frontend transmet le message et l'historique récent au backend.<br>5. Le service RAG sélectionne les chunks pertinents.<br>6. Le service Agent construit le contexte et génère la réponse.<br>7. La conversation est enregistrée pour conserver le contexte.<br>8. Le frontend affiche la réponse, les sources et la qualité du match. |
| Enchaînements alternatifs | Si le message est vide, la requête est refusée. Si aucune connaissance pertinente n'est trouvée, l'agent le signale et peut recommander de contacter un téléopérateur. |
| Post conditions | Le client dispose d'une réponse contextualisée et l'historique de conversation est enrichi. |

**Description textuelle du cas d'utilisation « Échanger des messages »**

**Tab. 7.4 : Description textuelle du cas d'utilisation « Échanger des messages »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Échanger des messages |
| Acteur | Client |
| Résumé | Le client échange des messages directs avec un téléopérateur sélectionné dans le catalogue. Ce cas inclut « Authentification ». |
| Pré-condition | Le client possède un compte valide et le téléopérateur ciblé existe dans la plateforme. |
| Scénario nominal | 1. Le client sélectionne un téléopérateur depuis l'annuaire.<br>2. Le système exécute le cas inclus « Authentification ».<br>3. Le frontend charge l'historique de la conversation entre le client et ce téléopérateur.<br>4. Le client saisit un nouveau message.<br>5. Le backend vérifie l'identité du client et l'existence du téléopérateur.<br>6. Un message direct avec le rôle « client » est créé.<br>7. Le frontend recharge la discussion et affiche le nouveau message.<br>8. Le client peut consulter ses autres conversations depuis la liste des discussions. |
| Enchaînements alternatifs | Si le contenu est vide, l'envoi est refusé. Si le téléopérateur n'existe pas, le système retourne une erreur. |
| Post conditions | Le message est enregistré et la conversation est mise à jour de part et d'autre. |

**Description textuelle du cas d'utilisation inclus « Authentification »**

**Tab. 7.5 : Description textuelle du cas d'utilisation inclus « Authentification »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Authentification |
| Acteur | Client (déclenché par les trois cas client) |
| Résumé | Le système vérifie la session du client avant d'autoriser l'accès à une action protégée. |
| Pré-condition | Le client a fourni un jeton JWT ou tente de se connecter. |
| Scénario nominal | 1. Le frontend transmet la requête accompagnée du jeton stocké localement.<br>2. Le backend reçoit le jeton et le décode.<br>3. Le backend vérifie la signature, la date d'expiration et le rôle.<br>4. Le profil client est chargé depuis la base.<br>5. Le contexte de la requête est enrichi avec l'identité du client.<br>6. L'opération demandée peut être exécutée. |
| Enchaînements alternatifs | Si le jeton est absent, invalide ou expiré, l'opération est refusée avec une erreur `401 Unauthorized`. Si le rôle n'est pas `client`, l'opération est refusée avec une erreur `403 Forbidden`. |
| Post conditions | L'identité du client est validée pour la durée de la requête. |

## 7.4 Conception

Dans cette section, nous présentons les différents diagrammes de séquence détaillés utilisés lors du cinquième sprint. Chaque cas d'utilisation est représenté par un diagramme qui décrit les interactions entre les acteurs, l'interface React, les routes du backend FastAPI et la base de données PostgreSQL, en explicitant les enchaînements alternatifs et le sous-processus d'authentification.

**Diagramme de séquence « Gérer les offres du catalogue »**

Ce diagramme de séquence décrit le processus de gestion du catalogue par l'administrateur, depuis l'édition d'une fiche de téléopérateur jusqu'à son retrait éventuel.

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder à la gestion du catalogue
    View->>Controller: 2 : Demander la liste des offres
    Controller->>Model: 3 : Charger les fiches
    Model->>DB: 4 : SELECT TeleopServiceListing
    DB-->>Model: 5 : Liste des fiches
    Model-->>Controller: 6 : Données
    Controller-->>View: 7 : Liste préparée
    View-->>Admin: 8 : Afficher le catalogue

    opt Publier ou modifier une offre
        Admin->>View: 9 : Saisir tarif, bio, langues, spécialités, disponibilité
        View->>Controller: 10 : Envoyer la mise à jour
        Controller->>Model: 11 : Vérifier le rôle téléopérateur
        Model->>DB: 12 : SELECT utilisateur ciblé
        DB-->>Model: 13 : Utilisateur trouvé
        alt Utilisateur sans rôle téléopérateur
            Model-->>Controller: 14 : Erreur
            Controller-->>View: 15 : Message d'erreur
            View-->>Admin: 16 : Afficher l'erreur
        else Utilisateur valide
            Model->>DB: 14 : INSERT ou UPDATE fiche
            DB-->>Model: 15 : Confirmation
            Model-->>Controller: 16 : Fiche enregistrée
            Controller-->>View: 17 : Succès
            View-->>Admin: 18 : Catalogue actualisé
        end
    end

    opt Retirer une offre du catalogue
        Admin->>View: 19 : Sélectionner et retirer une fiche
        View->>Controller: 20 : Envoyer la suppression
        Controller->>Model: 21 : Supprimer ou désactiver la fiche
        Model->>DB: 22 : DELETE ou UPDATE is_available
        DB-->>Model: 23 : Confirmation
        Model-->>Controller: 24 : Opération effectuée
        Controller-->>View: 25 : Succès
        View-->>Admin: 26 : Offre retirée
    end
```

**Fig. 7.2 : Diagramme de séquence « Gérer les offres du catalogue »**

**Diagramme de séquence « Consulter et rechercher des téléopérateurs »**

Ce diagramme de séquence décrit le processus de consultation et de recherche des téléopérateurs par le client, depuis le chargement initial de l'annuaire jusqu'à l'ouverture d'une fiche détaillée.

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Client,DB: ref : Authentification

    Client->>View: 1 : Accéder à l'annuaire
    View->>Controller: 2 : Demander les téléopérateurs disponibles
    Controller->>Model: 3 : Charger les fiches et agrégats
    Model->>DB: 4 : SELECT téléopérateurs + fiches
    DB-->>Model: 5 : Profils
    Model->>DB: 6 : Calculer les scores vocaux agrégés
    DB-->>Model: 7 : Indicateurs
    Model-->>Controller: 8 : Liste enrichie
    Controller-->>View: 9 : Cartes préparées
    View-->>Client: 10 : Afficher l'annuaire

    opt Rechercher un profil
        Client->>View: 11 : Saisir un mot-clé
        View->>View: 12 : Filtrer les cartes localement
        View-->>Client: 13 : Afficher les résultats filtrés
    end

    opt Filtrer la disponibilité
        Client->>View: 14 : Activer "Tous les profils"
        View->>Controller: 15 : Demander la liste complète
        Controller->>Model: 16 : Charger sans filtre
        Model->>DB: 17 : SELECT tous les téléopérateurs
        DB-->>Model: 18 : Profils
        Model-->>Controller: 19 : Liste complète
        Controller-->>View: 20 : Données
        View-->>Client: 21 : Afficher tous les profils
    end

    opt Consulter une fiche détaillée
        Client->>View: 22 : Sélectionner un téléopérateur
        View->>Controller: 23 : Demander le détail
        Controller->>Model: 24 : Charger fiche + scores
        Model->>DB: 25 : SELECT détail
        DB-->>Model: 26 : Données complètes
        Model-->>Controller: 27 : Profil détaillé
        Controller-->>View: 28 : Détail préparé
        View-->>Client: 29 : Afficher la fiche
    end
```

**Fig. 7.3 : Diagramme de séquence « Consulter et rechercher des téléopérateurs »**

**Diagramme de séquence « Utiliser l'agent intelligent »**

Ce diagramme de séquence décrit le processus d'interaction du client avec l'agent intelligent, depuis la formulation d'une question jusqu'à la restitution de la réponse contextualisée.

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Client,DB: ref : Authentification

    Client->>View: 1 : Accéder à l'agent intelligent
    View-->>Client: 2 : Afficher l'interface de conversation
    Client->>View: 3 : Saisir un message
    View->>Controller: 4 : Envoyer le message et l'historique
    Controller->>Model: 5 : Rechercher la connaissance et générer la réponse
    Model->>DB: 6 : SELECT chunks pertinents
    DB-->>Model: 7 : Chunks et sources
    Model-->>Controller: 8 : Réponse construite
    Controller->>Model: 9 : Enregistrer la conversation
    Model->>DB: 10 : INSERT messages
    DB-->>Model: 11 : Confirmation
    Controller-->>View: 12 : Réponse et sources
    View-->>Client: 13 : Afficher la réponse

    opt Aucune connaissance pertinente
        Controller-->>View: 14 : Suggérer un téléopérateur
        View-->>Client: 15 : Afficher la suggestion
    end
```

**Fig. 7.4 : Diagramme de séquence « Utiliser l'agent intelligent »**

**Diagramme de séquence « Échanger des messages »**

Ce diagramme de séquence décrit le processus d'échange de messages directs entre le client et un téléopérateur, depuis l'ouverture d'une discussion jusqu'à la consultation de la liste des conversations.

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Client,DB: ref : Authentification

    Client->>View: 1 : Sélectionner un téléopérateur depuis l'annuaire
    View->>Controller: 2 : Demander l'historique de la discussion
    Controller->>Model: 3 : Charger les messages
    Model->>DB: 4 : SELECT messages chronologiques
    DB-->>Model: 5 : Historique
    Model-->>Controller: 6 : Messages
    Controller-->>View: 7 : Historique préparé
    View-->>Client: 8 : Afficher la conversation

    opt Envoyer un message
        Client->>View: 9 : Saisir et envoyer le message
        View->>Controller: 10 : Transmettre le message
        Controller->>Model: 11 : Valider et enregistrer
        alt Contenu vide ou téléopérateur introuvable
            Model-->>Controller: 12 : Erreur
            Controller-->>View: 13 : Message d'erreur
            View-->>Client: 14 : Afficher l'erreur
        else Données valides
            Model->>DB: 12 : INSERT ClientDirectMessage
            DB-->>Model: 13 : Confirmation
            Model-->>Controller: 14 : Message créé
            Controller-->>View: 15 : Succès
            View-->>Client: 16 : Afficher le nouveau message
        end
    end

    opt Consulter la liste des discussions
        Client->>View: 17 : Ouvrir la liste des conversations
        View->>Controller: 18 : Demander les discussions récentes
        Controller->>Model: 19 : Regrouper les messages par téléopérateur
        Model->>DB: 20 : SELECT discussions récentes
        DB-->>Model: 21 : Liste regroupée
        Model-->>Controller: 22 : Discussions
        Controller-->>View: 23 : Liste préparée
        View-->>Client: 24 : Afficher les discussions
    end
```

**Fig. 7.5 : Diagramme de séquence « Échanger des messages »**

**Diagramme de séquence « Authentification » (cas inclus)**

Ce diagramme de séquence décrit le sous-processus d'authentification du client, mobilisé par les trois cas d'utilisation client afin d'autoriser l'accès à toute opération protégée.

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Client->>View: 1 : Saisir email et mot de passe
    View->>Controller: 2 : Envoyer les identifiants
    Controller->>Model: 3 : Vérifier les identifiants
    Model->>DB: 4 : SELECT ClientProfile par email
    DB-->>Model: 5 : Résultat

    alt Compte introuvable ou mot de passe invalide
        Model-->>Controller: 6 : Échec
        Controller-->>View: 7 : Message d'erreur
        View-->>Client: 8 : Afficher l'erreur
    else Identifiants valides
        Model-->>Controller: 6 : Compte vérifié
        Controller->>Model: 7 : Générer le jeton JWT
        Model-->>Controller: 8 : Jeton et profil
        Controller-->>View: 9 : Réponse d'authentification
        View->>View: 10 : Sauvegarder la session
        View-->>Client: 11 : Accès aux fonctions client
    end
```

**Fig. 7.6 : Diagramme de séquence « Authentification » (cas inclus)**

## 7.5 Diagramme de classes sprint 5

Le diagramme de classes du sprint rassemble les principales entités et composants manipulés par le module marketplace. Il modélise les pages frontend React, les routers et services FastAPI ainsi que les entités persistées en base PostgreSQL, en explicitant la séparation entre comptes internes et profils clients externes, ainsi que les relations qu'entretiennent ces classes au sein de la plateforme.

```mermaid
classDiagram
    class MarketplacePage {
        list listings
        string searchText
        boolean availableOnly
        loadListings()
        openProfile()
        openMessages()
    }

    class MarketplaceAgent {
        list messages
        sendMessage()
    }

    class UserMessages {
        list threads
        loadThreads()
        sendMessage()
    }

    class AdminCatalogPage {
        list listings
        loadListings()
        publishListing()
        updateListing()
        removeListing()
    }

    class PublicMarketplaceRouter {
        client_register()
        client_login()
        list_teleoperateurs()
        get_teleoperateur_detail()
        post_client_message()
        get_client_messages()
        agent_chat()
    }

    class StaffMarketplaceRouter {
        list_listings()
        update_availability()
        remove_listing()
    }

    class AuthGuard {
        verify_client_token()
        verify_admin_token()
    }

    class AggregateService {
        compute_voice_aggregates()
    }

    class AgentService {
        build_knowledge_block()
        get_agent_reply()
    }

    class User {
        UUID id
        string first_name
        string last_name
        string email
        string role
        string job_title
        string image_url
    }

    class Admin {
        UUID id
        string first_name
        string last_name
        string email
    }

    class ClientProfile {
        UUID id
        string name
        string email
        text password_hash
        string company
        string phone
        datetime created_at
    }

    class TeleopServiceListing {
        UUID id
        UUID user_id
        boolean is_available
        float hourly_rate
        string currency
        text bio
        json specializations
        json languages
        float rating
        int total_sessions
        UUID set_by_admin_id
        datetime updated_at
    }

    class ClientDirectMessage {
        UUID id
        UUID client_id
        UUID teleop_id
        string role
        text content
        datetime created_at
    }

    class VoiceAnalysis {
        UUID id
        UUID user_id
        float overall_score
        float clarity_score
        float pace_score
        float emotion_score
        float neutrality_score
        float call_center_score
        datetime analyzed_at
    }

    class AgentChatSession {
        UUID id
        UUID client_id
        string role
        text content
        json sources
    }

    MarketplacePage --> PublicMarketplaceRouter
    MarketplaceAgent --> PublicMarketplaceRouter
    UserMessages --> PublicMarketplaceRouter
    AdminCatalogPage --> StaffMarketplaceRouter
    PublicMarketplaceRouter --> AuthGuard
    PublicMarketplaceRouter --> AggregateService
    PublicMarketplaceRouter --> AgentService
    StaffMarketplaceRouter --> AuthGuard
    ClientProfile "1" --> "0..*" ClientDirectMessage : envoie
    User "1" --> "0..*" ClientDirectMessage : reçoit
    User "1" --> "0..1" TeleopServiceListing : possède
    Admin "1" --> "0..*" TeleopServiceListing : configure
    User "1" --> "0..*" VoiceAnalysis : réalise
    VoiceAnalysis ..> TeleopServiceListing : alimente les scores publics
    ClientProfile "1" --> "0..*" AgentChatSession : converse
```

**Fig. 7.7 : Diagramme de classes sprint 5**

## 7.6 Réalisation

La phase de réalisation a permis de transformer les éléments d'analyse et de conception en interfaces concrètes au service des deux acteurs du marketplace. Les écrans présentés dans la suite traduisent visuellement le parcours administrateur de gestion du catalogue et le parcours client de découverte, de dialogue et de mise en relation.

**Interface « Gestion du catalogue »**

Cette interface est destinée à l'administrateur en charge du catalogue. Elle restitue la liste des téléopérateurs susceptibles d'apparaître dans le marketplace et permet, pour chacun, de renseigner les informations commerciales nécessaires à la publication : tarif, devise, biographie, spécialités et langues. Un mécanisme simple d'activation contrôle la visibilité d'une fiche auprès des clients, et un retrait définitif reste possible afin d'adapter le catalogue à la disponibilité réelle des équipes.

**Fig. 7.8 : Interface « Gestion du catalogue »**

**Interface « Annuaire des téléopérateurs »**

Cette interface est le point d'entrée du parcours client. Elle présente, sous forme de cartes professionnelles, les téléopérateurs proposés par la plateforme, en mettant en évidence leur identité, leur disponibilité, leur expertise et les indicateurs vocaux agrégés issus des analyses précédentes. Une barre de recherche et un filtre de disponibilité permettent au client d'affiner sa sélection, et l'ouverture d'une fiche détaillée lui donne une vision plus approfondie du profil concerné.

**Fig. 7.9 : Interface « Annuaire des téléopérateurs »**

**Interface « Agent intelligent du marketplace »**

Cette interface met à disposition du client un assistant conversationnel capable de répondre à ses questions de manière contextualisée. L'utilisateur dialogue en langage naturel et reçoit, en retour, une réponse argumentée enrichie de ses sources. L'historique des échanges est conservé pendant la session du client, ce qui permet à l'agent de maintenir le fil de la conversation et, lorsque la demande dépasse le cadre de la base de connaissances, de suggérer une mise en relation avec un téléopérateur.

**Fig. 7.10 : Interface « Agent intelligent du marketplace »**

**Interface « Messagerie directe »**

Cette interface permet au client d'entamer un échange écrit avec le téléopérateur de son choix. Elle s'ouvre depuis l'annuaire et restitue l'historique chronologique de la discussion concernée, offrant ainsi au client une vue continue de ses échanges. Une vue dédiée regroupe par ailleurs l'ensemble des conversations actives, afin que le client puisse retrouver rapidement n'importe quel téléopérateur précédemment contacté.

**Fig. 7.11 : Interface « Messagerie directe »**

## 7.7 Conclusion

Ce chapitre a mis en lumière le cinquième sprint du projet, se concentrant sur l'ouverture de la plateforme **VoiceScore** vers les clients professionnels à travers un véritable espace marketplace. À travers l'analyse des besoins, la conception des quatre cas d'utilisation principaux et du cas inclus « Authentification », les diagrammes de séquence associés, le diagramme de classes consolidé ainsi que la présentation des interfaces utilisateur, nous avons jeté les bases solides d'un parcours client structuré, sécurisé et lisible.

Au-delà de sa contribution fonctionnelle, ce sprint apporte une dimension stratégique au projet : il valorise auprès des entreprises clientes les compétences vocales suivies et mesurées par la plateforme, et concrétise la mise en relation entre l'offre et la demande au sein d'un même outil. La séparation claire entre la responsabilité éditoriale de l'administrateur et les usages du client garantit la cohérence du catalogue et la fluidité du parcours utilisateur. Ce chapitre clôt ainsi la partie réalisation du rapport et prépare la conclusion générale, dans laquelle nous reviendrons sur l'ensemble des livrables et sur les perspectives d'évolution de la plateforme.
