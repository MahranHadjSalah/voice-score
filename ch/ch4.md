# Chapitre 4

## SPRINT 2 : AUTHENTIFICATION ET INSCRIPTION

## 4.1 Introduction

Le deuxième sprint de notre projet de fin d'études s'inscrit dans la continuité directe du sprint précédent. Après avoir doté le téléopérateur d'un environnement vocal local autonome, il devient nécessaire d'ouvrir la plateforme **VoiceScore** à l'ensemble des acteurs métier en posant un socle d'identité fiable. Ce sprint est donc consacré à la conception et à la mise en œuvre du module d'authentification et d'inscription, considéré comme une brique transversale indispensable au bon fonctionnement de la solution.

L'authentification constitue le point d'entrée unique de la plateforme et conditionne la confidentialité, l'intégrité et la traçabilité des opérations réalisées par chaque profil. L'inscription, quant à elle, formalise l'entrée du client sur la marketplace en lui ouvrant un espace personnel. La maîtrise de ces deux processus est donc une exigence fonctionnelle et sécuritaire majeure pour notre projet. Ce chapitre présente successivement la planification du sprint, l'analyse fonctionnelle, la conception UML (cas d'utilisation, séquence et classes) ainsi que la réalisation technique des interfaces et des services associés.

## 4.2 Backlog du sprint 2

Le tableau ci-dessous décrit le backlog du sprint 2 :

**Tab. 4.0 : Backlog du sprint 2**

| ID | Thème | User Story | Priorité |
| --- | --- | --- | --- |
| 1 | Connexion administrateur | En tant qu'administrateur, je veux me connecter afin d'accéder aux interfaces de supervision et de gestion. | Haute |
| 2 | Connexion manager | En tant que manager, je veux me connecter afin de gérer les connaissances, les feedbacks, les tickets et la marketplace. | Haute |
| 3 | Connexion téléopérateur | En tant que téléopérateur, je veux me connecter afin d'accéder à mon tableau de bord, mes analyses et mon coaching. | Haute |
| 4 | Connexion client | En tant que client, je veux me connecter afin d'accéder à mon espace et communiquer avec les téléopérateurs. | Haute |
| 5 | Inscription client | En tant que client, je veux créer un compte afin d'utiliser les services de la marketplace. | Haute |
| 6 | Vérification des identifiants | En tant que système, je veux vérifier l'email et le mot de passe afin d'empêcher tout accès non autorisé. | Haute |
| 7 | Génération du jeton d'accès | En tant que système, je veux générer un jeton après une connexion réussie afin d'identifier l'utilisateur dans les requêtes suivantes. | Haute |
| 8 | Gestion de session frontend | En tant qu'utilisateur connecté, je veux garder ma session active pendant la navigation afin d'éviter de me reconnecter à chaque page. | Haute |
| 9 | Protection des routes | En tant que système, je veux protéger les pages privées afin d'empêcher un utilisateur non connecté d'y accéder. | Haute |
| 10 | Déconnexion | En tant qu'utilisateur, je veux me déconnecter afin de fermer proprement ma session. | Moyenne |
| 11 | Gestion des erreurs | En tant qu'utilisateur, je veux recevoir un message clair lorsque mes identifiants sont incorrects ou que mon email existe déjà. | Moyenne |
| 12 | Redirection selon le rôle | En tant qu'utilisateur, je veux être redirigé automatiquement vers mon espace après connexion. | Haute |

## 4.3 Analyse

La phase d'analyse a pour objectif de clarifier le périmètre fonctionnel du sprint et d'identifier précisément les interactions attendues entre les acteurs et le système. L'étude menée a permis de dégager deux processus distincts mais étroitement liés : l'accès des utilisateurs internes (administrateur, manager, téléopérateur) à leur espace de travail, et l'enrôlement d'un client externe sur la marketplace. Bien que les déclencheurs et les profils diffèrent, ces deux processus partagent une étape commune de contrôle d'identité, ce qui justifie sa modélisation sous forme de cas d'utilisation inclus.

Dans la suite de cette section, nous présentons d'abord le diagramme des cas d'utilisation, qui synthétise sous forme graphique les interactions entre les quatre acteurs et le module d'authentification et d'inscription. Nous formalisons ensuite ces interactions à travers les descriptions textuelles détaillées, en explicitant pour chaque cas le scénario nominal, les enchaînements alternatifs et les conditions de pré- et post-exécution. Cette analyse servira de référence aux diagrammes de séquence présentés dans la section de conception.

### 4.3.1 Diagramme des cas d'utilisation sprint 2

Le diagramme suivant représente les cas d'utilisation du module d'authentification et d'inscription. Quatre acteurs sont concernés — administrateur, manager, téléopérateur et client — autour de deux cas principaux : **Se connecter** et **Créer un compte**. Ces deux cas incluent un cas commun, **Authentification**, qui regroupe la vérification d'identité et la génération du jeton d'accès.

```mermaid
flowchart LR
    Admin(["Administrateur"])
    Manager(["Manager"])
    Teleop(["Téléopérateur"])
    Client(["Client"])

    subgraph AuthModule["Module Authentification & Inscription"]
        Login(("Se connecter"))
        Register(("Créer un compte"))
        Auth(("Authentification"))
    end

    Admin --- Login
    Manager --- Login
    Teleop --- Login
    Client --- Login
    Client --- Register

    Login -.->|<<include>>| Auth
    Register -.->|<<include>>| Auth
```

**Fig. 4.1 : Diagramme des cas d'utilisation sprint 2**

### 4.3.2 Description textuelle des cas d'utilisation

**Description textuelle du cas d'utilisation « Se connecter »**

**Tab. 4.1 : Description textuelle du cas d'utilisation « Se connecter »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Se connecter |
| Acteurs | Administrateur, Manager, Téléopérateur, Client |
| Résumé | L'utilisateur effectue l'authentification via son email et son mot de passe afin d'accéder à l'espace privé correspondant à son rôle. |
| Pré-condition | L'utilisateur dispose d'un compte valide dans la plateforme et la page de connexion est activée. |
| Scénario nominal | 1. Le système affiche la page de connexion.<br>2. L'utilisateur choisit son rôle (administrateur, manager, téléopérateur ou client).<br>3. L'utilisateur saisit son email et son mot de passe.<br>4. Le frontend envoie les identifiants vers l'endpoint adapté au rôle.<br>5. Le système exécute le cas inclus « Authentification ».<br>6. Le backend retourne le jeton d'accès et le profil de l'utilisateur.<br>7. Le frontend sauvegarde le jeton et les informations dans le contexte d'authentification.<br>8. Le système redirige l'utilisateur vers son espace privé. |
| Enchaînements alternatifs | Si l'email est inconnu ou si le mot de passe est incorrect, le système affiche un message d'erreur. Si le rôle choisi ne correspond pas au compte, la connexion est refusée. |
| Post conditions | Redirection de l'utilisateur vers son espace approprié selon son rôle. |

**Description textuelle du cas d'utilisation « Créer un compte »**

**Tab. 4.2 : Description textuelle du cas d'utilisation « Créer un compte »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Créer un compte |
| Acteur | Client |
| Résumé | Le client crée un nouveau compte en fournissant ses informations personnelles afin d'accéder aux services de la marketplace. |
| Pré-condition | Le client dispose d'une adresse email valide et la page d'inscription est activée. |
| Scénario nominal | 1. Le système affiche la page d'inscription.<br>2. Le client saisit ses informations personnelles (nom, email, mot de passe, entreprise, téléphone).<br>3. Le système vérifie la validité et la cohérence des données saisies.<br>4. Le système vérifie si l'adresse email est déjà utilisée.<br>5. Si l'adresse email n'est pas déjà utilisée, le backend hache le mot de passe puis crée le profil client en base.<br>6. Le système exécute le cas inclus « Authentification » et délivre un jeton d'accès.<br>7. Le frontend connecte automatiquement le client et le redirige vers son espace. |
| Enchaînements alternatifs | * Si les données saisies sont erronées, le système affiche un message d'erreur.<br>* Si l'adresse email est déjà utilisée, le système affiche un message d'erreur indiquant que l'adresse email existe déjà. |
| Post conditions | Un nouveau compte client est créé et une session client est ouverte sur la marketplace. |

**Description textuelle du cas d'utilisation inclus « Authentification »**

**Tab. 4.3 : Description textuelle du cas d'utilisation inclus « Authentification »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Authentification |
| Acteur | Système |
| Résumé | Cas d'utilisation inclus par « Se connecter » et « Créer un compte ». Il assure la vérification d'identité et la délivrance d'un jeton d'accès. |
| Pré-condition | Le système dispose des informations d'identification de l'utilisateur (compte existant ou en cours de création). |
| Scénario nominal | 1. Le backend reçoit l'email et le mot de passe (ou le compte nouvellement créé).<br>2. Le backend recherche l'enregistrement correspondant dans la base.<br>3. Le backend vérifie le mot de passe haché à l'aide du service de hachage.<br>4. Le backend vérifie la correspondance du rôle attendu.<br>5. Le service JWT génère un jeton d'accès contenant l'email et le rôle.<br>6. Le backend retourne le jeton et le profil au frontend. |
| Enchaînements alternatifs | Si le compte n'existe pas, si le mot de passe est invalide ou si le rôle ne correspond pas, le backend retourne une erreur `401 Unauthorized`. |
| Post conditions | Un jeton d'accès valide est délivré au client appelant pour la session courante. |

## 4.4 Conception

Dans cette section, nous présentons les différents diagrammes de séquence détaillés utilisés lors du deuxième sprint. Chaque cas d'utilisation est représenté par un diagramme qui décrit les interactions entre l'utilisateur, l'interface React, le contexte d'authentification, les routes du backend FastAPI et la base de données PostgreSQL.

**Diagramme de séquence « Se connecter »**

Ce diagramme de séquence décrit le processus de connexion d'un utilisateur dans le système, depuis la saisie des identifiants jusqu'à la redirection vers l'espace privé associé à son rôle.

```mermaid
sequenceDiagram
    actor User as :Utilisateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    User->>View: 1 : Accéder à la page de connexion
    View-->>User: 2 : Afficher le formulaire et le sélecteur de rôle
    User->>View: 3 : Choisir le rôle et saisir email + mot de passe
    View->>Controller: 4 : Envoyer les identifiants

    Note over Controller,DB: ref : Authentification

    Controller->>Model: 5 : Vérifier les identifiants
    Model->>DB: 6 : SELECT compte par email
    DB-->>Model: 7 : Compte trouvé
    Model-->>Controller: 8 : Résultat de vérification

    alt Identifiants invalides
        Controller-->>View: 9 : Message d'erreur
        View-->>User: 10 : Afficher l'erreur
    else Identifiants valides
        Controller-->>View: 9 : Jeton et profil
        View->>View: 10 : Sauvegarder la session
        View-->>User: 11 : Rediriger vers l'espace du rôle
    end
```

**Fig. 4.2 : Diagramme de séquence « Se connecter »**

**Diagramme de séquence « Créer un compte »**

Ce diagramme de séquence décrit le processus d'inscription d'un client dans le système, depuis le remplissage du formulaire jusqu'à l'ouverture automatique de la session sur la marketplace.

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Client->>View: 1 : Accéder à la page d'inscription
    View-->>Client: 2 : Afficher le formulaire
    Client->>View: 3 : Saisir nom, email, mot de passe, entreprise, téléphone
    View->>Controller: 4 : Envoyer les informations
    Controller->>Model: 5 : Vérifier l'unicité de l'email
    Model->>DB: 6 : SELECT compte par email
    DB-->>Model: 7 : Résultat

    alt Email déjà utilisé
        Model-->>Controller: 8 : Conflit
        Controller-->>View: 9 : Message d'erreur
        View-->>Client: 10 : Afficher l'erreur
    else Email libre
        Model->>DB: 8 : INSERT nouveau compte
        DB-->>Model: 9 : Compte créé
        Model-->>Controller: 10 : Profil créé

        Note over Controller,DB: ref : Authentification

        Controller-->>View: 11 : Jeton et profil
        View->>View: 12 : Sauvegarder la session
        View-->>Client: 13 : Rediriger vers l'espace client
    end
```

**Fig. 4.3 : Diagramme de séquence « Créer un compte »**

**Diagramme de séquence « Authentification » (cas inclus)**

Ce diagramme de séquence décrit le processus de vérification d'identité et de génération du jeton d'accès, déclenché à la fois par la connexion et par la création de compte.

```mermaid
sequenceDiagram
    actor User as :Utilisateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    User->>View: 1 : Soumettre les identifiants
    View->>Controller: 2 : Transmettre la demande d'authentification
    Controller->>Model: 3 : Rechercher le compte
    Model->>DB: 4 : SELECT compte par email
    DB-->>Model: 5 : Résultat de la recherche

    alt Compte introuvable ou mot de passe invalide
        Model-->>Controller: 6 : Échec de vérification
        Controller-->>View: 7 : Message d'erreur
        View-->>User: 8 : Afficher l'erreur
    else Identifiants valides
        Model-->>Controller: 6 : Compte vérifié
        Controller->>Model: 7 : Générer le jeton d'accès
        Model-->>Controller: 8 : Jeton et profil
        Controller-->>View: 9 : Réponse d'authentification
        View-->>User: 10 : Session ouverte
    end
```

**Fig. 4.4 : Diagramme de séquence « Authentification » (cas inclus)**

## 4.5 Diagramme de classes sprint 2

Le diagramme de classes du sprint représente les principales entités et composants utilisés dans le module d'authentification et d'inscription. Il regroupe les classes métier de la base de données, les schémas de requête, les services backend FastAPI et les composants frontend React responsables de la session.

```mermaid
classDiagram
    class LoginPage {
        string role
        string email
        string password
        string error
        bool loading
        handleSubmit()
    }

    class RegisterPage {
        string name
        string email
        string password
        string company
        string phone
        handleSubmit()
        handleChange()
    }

    class AuthContext {
        object adminUser
        object managerUser
        object currentUser
        object clientUser
        loginAdmin()
        loginManager()
        loginUser()
        loginClient()
        logoutAdmin()
        logoutManager()
        logoutUser()
        logoutClient()
    }

    class ProtectedRoute {
        bool hasSession
        checkAccess()
        redirectToLogin()
    }

    class HttpClient {
        string baseURL
        attachBearerToken()
        handleUnauthorized()
    }

    class AuthRouter {
        admin_login()
        manager_login()
        teleoperateur_login()
        user_login()
    }

    class PublicMarketplaceRouter {
        client_register()
        client_login()
    }

    class AuthService {
        verify_password()
        get_password_hash()
        create_access_token()
        decode_token()
    }

    class LoginRequest {
        string email
        string password
    }

    class ClientRegisterRequest {
        string name
        string email
        string password
        string company
        string phone
    }

    class Admin {
        UUID id
        string first_name
        string last_name
        string email
        string password_hash
        string role
    }

    class User {
        UUID id
        string first_name
        string last_name
        string email
        string password_hash
        string role
    }

    class ClientProfile {
        UUID id
        string name
        string email
        string password_hash
        string company
        string phone
    }

    LoginPage --> AuthContext
    LoginPage --> AuthRouter
    LoginPage --> PublicMarketplaceRouter
    RegisterPage --> PublicMarketplaceRouter
    RegisterPage --> AuthContext
    ProtectedRoute --> AuthContext
    HttpClient --> AuthContext
    HttpClient --> AuthRouter
    AuthRouter --> LoginRequest
    AuthRouter --> AuthService
    AuthRouter --> Admin
    AuthRouter --> User
    PublicMarketplaceRouter --> ClientRegisterRequest
    PublicMarketplaceRouter --> AuthService
    PublicMarketplaceRouter --> ClientProfile
    AuthService --> Admin
    AuthService --> User
    AuthService --> ClientProfile
```

**Fig. 4.5 : Diagramme de classes sprint 2**

## 4.6 Réalisation

Cette section est consacrée à la présentation concrète du travail effectué au cours du sprint. Elle illustre, au moyen de captures d'écran, la traduction des éléments d'analyse et de conception en composants fonctionnels intégrés à la plateforme **VoiceScore**.

**Interface « Connexion »**

Cette interface constitue le point d'entrée commun à tous les profils utilisateurs de la plateforme. Elle offre une expérience unifiée tout en respectant la séparation des rôles : l'utilisateur sélectionne d'abord son profil, saisit ensuite ses identifiants, puis valide le formulaire. Le frontend route alors la demande vers l'endpoint adapté au rôle choisi, le backend procède à la vérification d'identité et délivre un jeton d'accès, après quoi l'utilisateur est redirigé vers l'espace privé qui lui est dédié.

**Fig. 4.6 : Interface « Connexion »**

**Interface « Inscription »**

Cette interface est destinée aux clients externes souhaitant rejoindre la marketplace. Elle propose un formulaire d'enrôlement structuré, demandant les informations strictement nécessaires à la création d'un profil, tout en laissant certains champs optionnels afin de fluidifier l'expérience. Une fois le formulaire soumis, le backend valide les données, garantit l'unicité de l'adresse électronique et procède à l'enregistrement sécurisé du compte. Le client est alors connecté de manière automatique, ce qui évite une étape supplémentaire et améliore le parcours d'entrée sur la plateforme.

**Fig. 4.7 : Interface « Inscription »**

**Interface « Session et protection des routes »**

Cette interface illustre les mécanismes mis en place pour maintenir et protéger la session de l'utilisateur connecté. Une fois l'authentification effectuée, le contexte applicatif conserve les informations relatives à l'utilisateur et veille à propager son identité aux différents appels échangés avec le serveur. L'accès aux pages privées est filtré par des composants de contrôle dédiés, garantissant qu'un utilisateur ne peut consulter que les espaces correspondant à son rôle. Une fonction de déconnexion, accessible depuis chaque espace, permet enfin à l'utilisateur de fermer proprement sa session.

**Fig. 4.8 : Interface « Session et protection des routes »**

## 4.7 Conclusion

Au terme de ce chapitre, nous avons décrit l'ensemble des étapes ayant conduit à la mise en place du module d'authentification et d'inscription de la plateforme **VoiceScore**. La démarche adoptée — du recueil des besoins à la conception UML, puis à la réalisation des interfaces et des services associés — a permis de produire un module à la fois cohérent sur le plan fonctionnel et solide sur le plan technique.

Plus largement, ce sprint constitue une étape structurante de notre projet de fin d'études, dans la mesure où il fournit le socle de confiance sur lequel reposeront les modules ultérieurs. La séparation explicite des rôles, la sécurisation des échanges et la centralisation de la gestion de session offrent un cadre maîtrisé pour aborder la suite du développement. Les fonctionnalités métier qui seront étudiées dans les prochains sprints — analyse vocale, supervision, marketplace, gestion des tickets et agent intelligent — pourront ainsi être conçues sur une identification fiable et univoque de l'utilisateur connecté.
