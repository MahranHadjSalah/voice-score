# Chapitre 2 : Sprint 0 - Phase de préparation

## 2.1 Introduction

Le sprint 0 représente la phase de préparation du projet. Il ne correspond pas encore au développement complet des fonctionnalités, mais il permet de poser les bases nécessaires pour organiser le travail, comprendre les besoins, identifier les acteurs, choisir les technologies et définir l'architecture générale de la solution.

Dans notre projet de fin d'études, cette phase est essentielle, car la solution à réaliser n'est pas une simple application isolée. Il s'agit d'une plateforme complète composée d'une application web et d'une application desktop, reliées à un même backend. L'application web assure la gestion, la supervision, l'administration, le suivi des utilisateurs, la gestion des tickets, la marketplace et l'exploitation de la base de connaissances. L'application desktop, quant à elle, permet au téléopérateur de travailler localement sur la qualité de sa voix à travers un mixeur audio, des outils de traitement vocal, l'enregistrement, l'analyse et le coaching.

Ce chapitre présente donc les éléments préparatoires du projet : les acteurs du système, les besoins fonctionnels et non fonctionnels, le backlog produit, le diagramme global des cas d'utilisation, les descriptions textuelles des cas, un diagramme de séquence pour chacun d'eux, le diagramme de classes global, les technologies choisies ainsi que l'architecture conceptuelle adoptée.

## 2.2 Identification des acteurs

L'identification des acteurs permet de déterminer les différents profils qui interagissent avec le système. Chaque acteur possède des droits, des responsabilités et des fonctionnalités adaptées à son rôle.

| Acteur | Description |
| --- | --- |
| Administrateur | Il possède le niveau d'accès le plus élevé. Il gère les utilisateurs, supervise les sessions desktop, gère la base de connaissances et consulte l'historique d'utilisation de la plateforme. |
| Manager | Il assure le suivi opérationnel : gestion des tickets ouverts par les utilisateurs et gestion de l'agent intelligent (configuration, test, validation des réponses). |
| Téléopérateur | Il utilise l'application desktop *Voice Mixer Professional* pour le traitement audio local. Il suit le programme de coaching vocal et analyse ses échantillons vocaux depuis l'application web. |
| Client | Il représente un utilisateur externe à l'entreprise. Il utilise l'agent intelligent, consulte la liste des téléopérateurs disponibles et échange des messages directs avec eux. |

Tous les acteurs partagent un point commun : chaque action sensible sur la plateforme passe par un cas inclus unique d'**Authentification** qui garantit que seul un utilisateur identifié et autorisé peut exécuter l'opération demandée.

## 2.3 Spécification des besoins

La spécification des besoins consiste à définir ce que le système doit fournir comme fonctionnalités et comme qualités. Les besoins fonctionnels décrivent les actions offertes aux utilisateurs, tandis que les besoins non fonctionnels décrivent les contraintes de qualité, de sécurité, de performance et d'ergonomie.

### 2.3.1 Besoins fonctionnels

Les besoins fonctionnels sont organisés selon les principaux modules du système.

**Authentification et contrôle d'accès**

- Permettre à chaque profil d'accéder à son espace selon son rôle.
- Sécuriser l'accès aux interfaces administrateur, manager, téléopérateur et client.
- Gérer les sessions utilisateurs, la déconnexion et la protection des routes privées.

**Administration de la plateforme**

- Créer, modifier, consulter et supprimer des comptes utilisateurs.
- Superviser les sessions desktop actives en temps réel.
- Gérer la base de connaissances (import de fichiers, saisie manuelle, suppression).
- Consulter l'historique des actions importantes de la plateforme.

**Gestion opérationnelle (manager)**

- Consulter, assigner et suivre les tickets ouverts par les utilisateurs.
- Configurer, tester et améliorer l'agent intelligent.
- Transformer une solution de ticket en connaissance réutilisable.

**Activité du téléopérateur**

- Suivre le programme de coaching vocal avec exercices et progression (XP, série, niveau).
- Utiliser le mixeur audio de l'application desktop (microphone, DSP, musique, enregistrement).
- Analyser un échantillon vocal et consulter les scores, recommandations et transcription.

**Services destinés aux clients**

- Utiliser l'agent intelligent pour obtenir une assistance immédiate.
- Voir la liste des téléopérateurs publiés dans le catalogue.
- Échanger des messages directs avec un téléopérateur sélectionné.

**Valorisation des données vocales et constitution d'un *dataset***

Ce besoin fonctionnel correspond au rôle stratégique de la plateforme : transformer la matière vocale et textuelle produite quotidiennement par l'activité du centre d'appels en un jeu de données structuré, exploitable et commercialisable auprès des centres de formation en intelligence artificielle. Ce processus s'organise en deux étapes complémentaires, l'une exécutée localement au poste du téléopérateur, l'autre prise en charge par le serveur sous le contrôle de l'administrateur.

- **Filtrage et purification de la voix au poste du téléopérateur.** Pendant chaque conversation, l'application desktop applique en temps réel une chaîne de traitement numérique du signal (réduction de bruit, égalisation, compression dynamique, atténuation des sibilantes) afin d'obtenir une voix claire et exploitable. Ce traitement améliore simultanément la qualité perçue côté client et produit un enregistrement homogène, propre à servir de matériau d'entraînement pour des modèles vocaux (apprentissage du timbre, modélisation des émotions, synthèse vocale).
- **Transcription audio en texte.** En parallèle, le moteur embarqué convertit la voix en un fichier texte segmenté et horodaté, enrichi de métadonnées (identifiant de poste, identifiant de session, durée, indicateurs vocaux agrégés). Ce fichier constitue la version exploitable du contenu de l'échange pour les usages NLP et la constitution de paires audio-texte alignées.
- **Transmission et stockage côté serveur.** L'audio purifié et son équivalent textuel sont transmis au backend, qui les rattache à la session correspondante et les conserve dans un espace dédié, distinct des données opérationnelles courantes.
- **Contrôle administratif et anonymisation.** L'administrateur consulte les contenus collectés, vérifie leur conformité au regard des règles de détection mises en place (informations personnelles, contenus sensibles) et écarte les segments qui ne pourraient pas être exploités.
- **Constitution du *dataset* d'entraînement.** Les contenus validés sont téléchargés, regroupés et structurés en jeux de données prêts à l'emploi, organisés selon plusieurs axes (timbre, émotion, paires audio-texte, registre conversationnel métier), puis mis à disposition des partenaires intéressés.

Ce besoin fonctionnel concrétise une seconde source de valeur pour la plateforme, complémentaire de son usage opérationnel : la voix échangée n'est plus seulement la matière d'un appel ponctuel, elle devient une ressource pérenne, structurée et valorisable sur le marché de l'intelligence artificielle.

### 2.3.2 Besoins non fonctionnels

Les besoins non fonctionnels définissent les qualités attendues de la plateforme.

**Sécurité.** Les données sensibles sont protégées, les mots de passe sont stockés sous forme chiffrée, les API sont protégées par authentification JWT et chaque utilisateur n'accède qu'aux fonctionnalités autorisées par son rôle.

**Performance.** Les interfaces répondent rapidement, les appels API sont optimisés, les opérations audio locales restent fluides et le système supporte plusieurs utilisateurs sans dégradation importante.

**Ergonomie.** Les interfaces sont claires, modernes et faciles à utiliser. Les informations importantes sont visibles rapidement et les formulaires sont simples et compréhensibles.

**Maintenabilité.** Le code est organisé en modules séparés, le backend, le frontend web et le desktop restent indépendants dans leur développement tout en partageant le même système, et les composants réutilisables sont séparés des pages principales.

**Évolutivité.** La plateforme permet l'ajout de nouvelles fonctionnalités. La base de connaissances peut évoluer avec de nouveaux documents, et les modules d'analyse vocale et de coaching peuvent être améliorés progressivement.

**Compatibilité.** L'application web est accessible depuis les navigateurs modernes, l'application desktop est installable sur Windows, macOS et Linux via Tauri, et les échanges entre web, desktop et backend passent par des API REST standardisées.

**Fiabilité.** Le système limite les pertes de données, les erreurs sont gérées proprement, les sessions desktop sont suivies même lors d'utilisations prolongées et les résultats importants (analyses, tickets, conversations) sont conservés.

## 2.4 Backlog du produit

Le backlog produit regroupe les principales fonctionnalités à développer. Il permet de prioriser le travail et d'organiser les tâches selon les sprints.

| ID | Acteur | Fonctionnalité | Sprint | User Story | Priorité |
| --- | --- | --- | --- | --- | --- |
| 1 | Tous | Authentification | 2 | En tant qu'utilisateur, je veux me connecter afin d'accéder à mon espace personnel. | Haute |
| 2 | Administrateur | Gérer les utilisateurs | 5 | En tant qu'administrateur, je veux gérer les comptes afin d'organiser l'accès à la plateforme. | Haute |
| 3 | Administrateur | Superviser les sessions desktop | 6 | En tant qu'administrateur, je veux suivre les sessions desktop afin de contrôler l'utilisation de l'application. | Haute |
| 4 | Administrateur | Gérer la base de connaissances | 5 | En tant qu'administrateur, je veux ajouter et supprimer des connaissances afin d'alimenter l'agent. | Haute |
| 5 | Administrateur | Consulter l'historique | 5 | En tant qu'administrateur, je veux consulter l'historique afin d'auditer les actions importantes. | Moyenne |
| 6 | Manager | Gérer les tickets | 5 | En tant que manager, je veux traiter les tickets afin de résoudre les demandes des utilisateurs. | Haute |
| 7 | Manager | Gérer l'agent intelligent | 5 | En tant que manager, je veux configurer et tester l'agent afin d'améliorer la qualité des réponses. | Haute |
| 8 | Téléopérateur | Suivre le coaching vocal | 6 | En tant que téléopérateur, je veux réaliser des exercices afin d'améliorer mes performances vocales. | Haute |
| 9 | Téléopérateur | Utiliser le mixeur application | 3 | En tant que téléopérateur, je veux utiliser le mixeur audio afin de préparer ma voix. | Haute |
| 10 | Téléopérateur | Analyser la voix | 6 | En tant que téléopérateur, je veux analyser un échantillon vocal afin de connaître mes scores. | Haute |
| 11 | Client | Utiliser l'agent intelligent | 8 | En tant que client, je veux dialoguer avec un agent afin d'obtenir une assistance immédiate. | Haute |
| 12 | Client | Voir la liste de téléopérateurs | 8 | En tant que client, je veux consulter le catalogue afin de trouver un téléopérateur adapté. | Haute |
| 13 | Client | Échanger des messages | 8 | En tant que client, je veux contacter un téléopérateur afin d'échanger sur mon besoin. | Haute |

## 2.5 Diagramme global des cas d'utilisation

Le diagramme global des cas d'utilisation présente, dans une vue unique, l'ensemble des interactions entre les acteurs et le système **AI Voice**. Quatre acteurs sont identifiés (Administrateur, Manager, Téléopérateur, Client) et douze cas d'utilisation principaux sont retenus. Chaque cas principal inclut le cas commun **Authentification**.

```mermaid
flowchart LR
    Admin(["Administrateur"])
    Manager(["Manager"])
    Teleop(["Téléopérateur"])
    Client(["Client"])

    subgraph System["System AI voice"]
        UC1(("Gérer les utilisateurs"))
        UC2(("Superviser les sessions desktop"))
        UC3(("Gérer la base de connaissances"))
        UC4(("Consulter l'historique"))
        UC5(("Gérer les tickets"))
        UC6(("Gérer l'agent intelligent"))
        UC7(("Suivre le coaching vocal"))
        UC8(("Utiliser le mixeur application"))
        UC9(("Analyser la voix"))
        UC10(("Utiliser l'agent intelligent"))
        UC11(("Voir la liste de téléopérateurs"))
        UC12(("Échanger des messages"))
        Auth(("Authentification"))
    end

    Admin --- UC1
    Admin --- UC2
    Admin --- UC3
    Admin --- UC4
    Manager --- UC5
    Manager --- UC6
    Teleop --- UC7
    Teleop --- UC8
    Teleop --- UC9
    Client --- UC10
    Client --- UC11
    Client --- UC12

    UC1 -.->|<<include>>| Auth
    UC2 -.->|<<include>>| Auth
    UC3 -.->|<<include>>| Auth
    UC4 -.->|<<include>>| Auth
    UC5 -.->|<<include>>| Auth
    UC6 -.->|<<include>>| Auth
    UC7 -.->|<<include>>| Auth
    UC8 -.->|<<include>>| Auth
    UC9 -.->|<<include>>| Auth
    UC10 -.->|<<include>>| Auth
    UC11 -.->|<<include>>| Auth
    UC12 -.->|<<include>>| Auth
```

**Fig. 2.1 : Diagramme global des cas d'utilisation - système AI Voice**

## 2.6 Descriptions textuelles des cas d'utilisation

Cette section fournit, pour chacun des cas d'utilisation du diagramme global, une description textuelle synthétique. Les détails complets de chaque cas sont repris dans les chapitres de sprint correspondants.

| Cas d'utilisation | Acteur | Résumé |
| --- | --- | --- |
| Gérer les utilisateurs | Administrateur | Création, consultation, modification et suppression des comptes utilisateurs (téléopérateurs, clients, personnel interne). |
| Superviser les sessions desktop | Administrateur | Suivi en temps réel des sessions de l'application desktop, des téléopérateurs en appel et des alertes de détection. |
| Gérer la base de connaissances | Administrateur | Import, saisie, consultation et suppression de documents et de chunks utilisés par l'agent intelligent. |
| Consulter l'historique | Administrateur | Consultation des événements importants tracés par la plateforme (création de compte, ouverture de ticket, capitalisation). |
| Gérer les tickets | Manager | Consultation, assignation, suivi et clôture des tickets ouverts par les utilisateurs, capitalisation des solutions. |
| Gérer l'agent intelligent | Manager | Configuration, test et amélioration de l'agent intelligent à partir des feedbacks utilisateurs et de la base de connaissances. |
| Suivre le coaching vocal | Téléopérateur | Consultation des exercices recommandés, exécution des exercices et suivi de la progression personnelle (XP, série, niveau). |
| Utiliser le mixeur application | Téléopérateur | Utilisation du mixeur audio de l'application desktop : microphone, DSP, musique de fond, enregistrement vocal. |
| Analyser la voix | Téléopérateur | Envoi d'un échantillon vocal et consultation des scores, recommandations et transcription. |
| Utiliser l'agent intelligent | Client | Dialogue avec l'agent intelligent pour obtenir une assistance immédiate à partir de la base de connaissances. |
| Voir la liste de téléopérateurs | Client | Consultation du catalogue des téléopérateurs disponibles, recherche par mot-clé, consultation d'une fiche détaillée. |
| Échanger des messages | Client | Envoi et consultation de messages directs avec un téléopérateur sélectionné dans le catalogue. |
| Authentification *(inclus)* | Tous | Vérification des identifiants ou du jeton JWT avant toute action sensible sur la plateforme. |

## 2.7 Diagrammes de séquence globaux

Conformément au diagramme des cas d'utilisation, chaque cas (principal ou inclus) est modélisé par un diagramme de séquence selon une représentation MVC simplifiée (Acteur / View / Controller / Model / Database). Les diagrammes présentés ici offrent une vue globale ; les versions détaillées figurent dans les chapitres de sprint dédiés.

### 2.7.1 Diagramme de séquence « Gérer les utilisateurs »

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder à la gestion des utilisateurs
    View->>Controller: 2 : Demander la liste
    Controller->>Model: 3 : Charger les utilisateurs
    Model->>DB: 4 : SELECT utilisateurs
    DB-->>Model: 5 : Liste
    Model-->>Controller: 6 : Données
    Controller-->>View: 7 : Liste préparée
    View-->>Admin: 8 : Afficher la liste

    opt Créer, modifier ou supprimer
        Admin->>View: 9 : Effectuer une action
        View->>Controller: 10 : Envoyer l'action
        Controller->>Model: 11 : Valider et appliquer
        Model->>DB: 12 : INSERT / UPDATE / DELETE
        DB-->>Model: 13 : Confirmation
        Model-->>Controller: 14 : Opération effectuée
        Controller-->>View: 15 : Succès
        View-->>Admin: 16 : Liste actualisée
    end
```

**Fig. 2.2 : Diagramme de séquence - Gérer les utilisateurs**

### 2.7.2 Diagramme de séquence « Superviser les sessions desktop »

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Ouvrir la supervision desktop
    View->>Controller: 2 : Demander l'état des sessions
    Controller->>Model: 3 : Charger sessions et appels
    Model->>DB: 4 : SELECT sessions actives
    DB-->>Model: 5 : Données
    Model-->>Controller: 6 : État initial
    Controller-->>View: 7 : Données préparées
    View-->>Admin: 8 : Afficher les sessions

    loop Événements temps réel
        Model->>Controller: 9 : Diffuser un événement
        Controller-->>View: 10 : Mettre à jour
        View-->>Admin: 11 : Actualiser les cartes
    end
```

**Fig. 2.3 : Diagramme de séquence - Superviser les sessions desktop**

### 2.7.3 Diagramme de séquence « Gérer la base de connaissances »

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder à la base de connaissances
    View-->>Admin: 2 : Afficher les modes d'ajout
    Admin->>View: 3 : Téléverser ou saisir un contenu
    View->>Controller: 4 : Envoyer le contenu
    Controller->>Model: 5 : Valider et préparer

    alt Contenu invalide
        Model-->>Controller: 6 : Erreur
        Controller-->>View: 7 : Message d'erreur
        View-->>Admin: 8 : Afficher l'erreur
    else Contenu valide
        Model->>DB: 6 : INSERT document et chunks
        DB-->>Model: 7 : Confirmation
        Model-->>Controller: 8 : Document créé
        Controller-->>View: 9 : Succès
        View-->>Admin: 10 : Connaissance ajoutée
    end
```

**Fig. 2.4 : Diagramme de séquence - Gérer la base de connaissances**

### 2.7.4 Diagramme de séquence « Consulter l'historique »

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder à l'historique
    View->>Controller: 2 : Demander les événements
    Controller->>Model: 3 : Charger l'historique
    Model->>DB: 4 : SELECT UsageHistory
    DB-->>Model: 5 : Événements
    Model-->>Controller: 6 : Données
    Controller-->>View: 7 : Liste préparée
    View-->>Admin: 8 : Afficher l'historique

    opt Filtrer par type ou par utilisateur
        Admin->>View: 9 : Appliquer un filtre
        View->>Controller: 10 : Recharger avec filtres
        Controller->>Model: 11 : Charger les événements filtrés
        Model->>DB: 12 : SELECT filtré
        DB-->>Model: 13 : Événements
        Model-->>Controller: 14 : Données
        Controller-->>View: 15 : Liste filtrée
        View-->>Admin: 16 : Afficher les résultats
    end
```

**Fig. 2.5 : Diagramme de séquence - Consulter l'historique**

### 2.7.5 Diagramme de séquence « Gérer les tickets »

```mermaid
sequenceDiagram
    actor Manager as :Manager
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Manager,DB: ref : Authentification

    Manager->>View: 1 : Accéder aux tickets
    View->>Controller: 2 : Demander la liste
    Controller->>Model: 3 : Charger les tickets
    Model->>DB: 4 : SELECT tickets
    DB-->>Model: 5 : Liste
    Model-->>Controller: 6 : Données
    Controller-->>View: 7 : Liste préparée
    View-->>Manager: 8 : Afficher les tickets

    opt Assigner ou résoudre un ticket
        Manager->>View: 9 : Effectuer une action
        View->>Controller: 10 : Envoyer l'action
        Controller->>Model: 11 : Mettre à jour le ticket
        Model->>DB: 12 : UPDATE ticket
        DB-->>Model: 13 : Confirmation
        Model-->>Controller: 14 : Mise à jour effectuée
        Controller-->>View: 15 : Succès
        View-->>Manager: 16 : Ticket actualisé
    end
```

**Fig. 2.6 : Diagramme de séquence - Gérer les tickets**

### 2.7.6 Diagramme de séquence « Gérer l'agent intelligent »

```mermaid
sequenceDiagram
    actor Manager as :Manager
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Manager,DB: ref : Authentification

    Manager->>View: 1 : Accéder à l'agent intelligent
    View->>Controller: 2 : Charger la configuration
    Controller->>Model: 3 : Lire les paramètres et la base
    Model->>DB: 4 : SELECT configuration et chunks
    DB-->>Model: 5 : Données
    Model-->>Controller: 6 : Configuration
    Controller-->>View: 7 : Préparer l'interface
    View-->>Manager: 8 : Afficher l'agent

    opt Tester une question
        Manager->>View: 9 : Saisir un message de test
        View->>Controller: 10 : Envoyer la requête
        Controller->>Model: 11 : Générer la réponse
        Model->>DB: 12 : SELECT chunks pertinents
        DB-->>Model: 13 : Données
        Model-->>Controller: 14 : Réponse
        Controller-->>View: 15 : Réponse et sources
        View-->>Manager: 16 : Afficher la réponse
    end
```

**Fig. 2.7 : Diagramme de séquence - Gérer l'agent intelligent**

### 2.7.7 Diagramme de séquence « Suivre le coaching vocal »

```mermaid
sequenceDiagram
    actor Teleop as :Téléopérateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Teleop,DB: ref : Authentification

    Teleop->>View: 1 : Accéder au coaching
    View->>Controller: 2 : Demander l'aperçu
    Controller->>Model: 3 : Charger exercices et progression
    Model->>DB: 4 : SELECT données coaching
    DB-->>Model: 5 : Données
    Model-->>Controller: 6 : Recommandations
    Controller-->>View: 7 : Aperçu préparé
    View-->>Teleop: 8 : Afficher XP et exercices

    opt Terminer un exercice
        Teleop->>View: 9 : Terminer l'exercice
        View->>Controller: 10 : Envoyer le résultat
        Controller->>Model: 11 : Calculer score et XP
        Model->>DB: 12 : UPDATE progression
        DB-->>Model: 13 : Confirmation
        Model-->>Controller: 14 : Feedback
        Controller-->>View: 15 : Résultat préparé
        View-->>Teleop: 16 : Afficher le feedback
    end
```

**Fig. 2.8 : Diagramme de séquence - Suivre le coaching vocal**

### 2.7.8 Diagramme de séquence « Utiliser le mixeur application »

```mermaid
sequenceDiagram
    actor Teleop as :Téléopérateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Teleop,DB: ref : Authentification

    Teleop->>View: 1 : Lancer l'application desktop
    View->>Controller: 2 : Initialiser le moteur audio
    Controller->>Model: 3 : Démarrer la session
    Model->>DB: 4 : INSERT DesktopSession
    DB-->>Model: 5 : Confirmation
    Model-->>Controller: 6 : Session active
    Controller-->>View: 7 : Interface prête
    View-->>Teleop: 8 : Afficher le mixeur

    opt Configurer et utiliser le mixeur
        Teleop->>View: 9 : Sélectionner micro, régler DSP, charger musique
        View->>Controller: 10 : Appliquer la configuration
        Controller->>Model: 11 : Mettre à jour le DSP local
        Model-->>Controller: 12 : Configuration appliquée
        Controller-->>View: 13 : Confirmation
        View-->>Teleop: 14 : Afficher l'état du mixeur
    end
```

**Fig. 2.9 : Diagramme de séquence - Utiliser le mixeur application**

### 2.7.9 Diagramme de séquence « Analyser la voix »

```mermaid
sequenceDiagram
    actor Teleop as :Téléopérateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Teleop,DB: ref : Authentification

    Teleop->>View: 1 : Accéder à l'analyse vocale
    View-->>Teleop: 2 : Afficher la zone d'envoi
    Teleop->>View: 3 : Sélectionner un fichier audio
    View->>Controller: 4 : Envoyer le fichier
    Controller->>Model: 5 : Vérifier et analyser

    alt Fichier invalide
        Model-->>Controller: 6 : Erreur
        Controller-->>View: 7 : Message d'erreur
        View-->>Teleop: 8 : Afficher l'erreur
    else Fichier valide
        Model->>DB: 6 : INSERT VoiceSample
        Model->>Model: 7 : Transcrire et calculer les scores
        Model->>DB: 8 : INSERT VoiceAnalysis
        DB-->>Model: 9 : Confirmation
        Model-->>Controller: 10 : Résultat
        Controller-->>View: 11 : Analyse préparée
        View-->>Teleop: 12 : Afficher scores et recommandations
    end
```

**Fig. 2.10 : Diagramme de séquence - Analyser la voix**

### 2.7.10 Diagramme de séquence « Utiliser l'agent intelligent »

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Client,DB: ref : Authentification

    Client->>View: 1 : Accéder à l'agent
    View-->>Client: 2 : Afficher la conversation
    Client->>View: 3 : Saisir un message
    View->>Controller: 4 : Envoyer le message
    Controller->>Model: 5 : Rechercher et générer la réponse
    Model->>DB: 6 : SELECT chunks pertinents
    DB-->>Model: 7 : Chunks et sources
    Model-->>Controller: 8 : Réponse construite
    Controller->>Model: 9 : Enregistrer la conversation
    Model->>DB: 10 : INSERT messages
    DB-->>Model: 11 : Confirmation
    Controller-->>View: 12 : Réponse et sources
    View-->>Client: 13 : Afficher la réponse
```

**Fig. 2.11 : Diagramme de séquence - Utiliser l'agent intelligent**

### 2.7.11 Diagramme de séquence « Voir la liste de téléopérateurs »

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Client,DB: ref : Authentification

    Client->>View: 1 : Accéder au catalogue
    View->>Controller: 2 : Demander la liste
    Controller->>Model: 3 : Charger les fiches
    Model->>DB: 4 : SELECT téléopérateurs disponibles
    DB-->>Model: 5 : Profils
    Model->>DB: 6 : Calculer les scores agrégés
    DB-->>Model: 7 : Indicateurs
    Model-->>Controller: 8 : Liste enrichie
    Controller-->>View: 9 : Cartes préparées
    View-->>Client: 10 : Afficher l'annuaire

    opt Rechercher ou filtrer
        Client->>View: 11 : Saisir un mot-clé ou un filtre
        View->>View: 12 : Filtrer les cartes
        View-->>Client: 13 : Afficher les résultats
    end
```

**Fig. 2.12 : Diagramme de séquence - Voir la liste de téléopérateurs**

### 2.7.12 Diagramme de séquence « Échanger des messages »

```mermaid
sequenceDiagram
    actor Client as :Client
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Client,DB: ref : Authentification

    Client->>View: 1 : Sélectionner un téléopérateur
    View->>Controller: 2 : Demander l'historique
    Controller->>Model: 3 : Charger les messages
    Model->>DB: 4 : SELECT messages chronologiques
    DB-->>Model: 5 : Historique
    Model-->>Controller: 6 : Messages
    Controller-->>View: 7 : Historique préparé
    View-->>Client: 8 : Afficher la conversation

    opt Envoyer un message
        Client->>View: 9 : Saisir et envoyer
        View->>Controller: 10 : Transmettre le message
        Controller->>Model: 11 : Valider et enregistrer
        alt Contenu vide
            Model-->>Controller: 12 : Erreur
            Controller-->>View: 13 : Message d'erreur
            View-->>Client: 14 : Afficher l'erreur
        else Données valides
            Model->>DB: 12 : INSERT message
            DB-->>Model: 13 : Confirmation
            Model-->>Controller: 14 : Message créé
            Controller-->>View: 15 : Succès
            View-->>Client: 16 : Afficher le message
        end
    end
```

**Fig. 2.13 : Diagramme de séquence - Échanger des messages**

### 2.7.13 Diagramme de séquence « Authentification » (cas inclus)

```mermaid
sequenceDiagram
    actor User as :Utilisateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    User->>View: 1 : Saisir email et mot de passe
    View->>Controller: 2 : Envoyer les identifiants
    Controller->>Model: 3 : Vérifier les identifiants
    Model->>DB: 4 : SELECT compte par email
    DB-->>Model: 5 : Résultat

    alt Identifiants invalides
        Model-->>Controller: 6 : Échec
        Controller-->>View: 7 : Message d'erreur
        View-->>User: 8 : Afficher l'erreur
    else Identifiants valides
        Model-->>Controller: 6 : Compte vérifié
        Controller->>Model: 7 : Générer le jeton JWT
        Model-->>Controller: 8 : Jeton et profil
        Controller-->>View: 9 : Réponse d'authentification
        View->>View: 10 : Sauvegarder la session
        View-->>User: 11 : Accès autorisé
    end
```

**Fig. 2.14 : Diagramme de séquence - cas d'utilisation inclus « Authentification »**

## 2.8 Diagramme de classes global

Le diagramme de classes global donne une vue synthétique des principales entités du système et de leurs relations. Il ne présente pas tous les attributs techniques, mais il montre les classes les plus importantes pour comprendre la structure générale de la plateforme.

```mermaid
classDiagram
    class User {
        UUID id
        string first_name
        string last_name
        string email
        string role
        string job_title
    }

    class Admin {
        UUID id
        string first_name
        string last_name
        string email
        string role
    }

    class ClientProfile {
        UUID id
        string name
        string email
        string company
        string phone
    }

    class VoiceSample {
        UUID id
        UUID user_id
        string filename
        float duration_seconds
    }

    class VoiceAnalysis {
        UUID id
        UUID sample_id
        text transcription
        float overall_score
        float call_center_score
        json recommendations
    }

    class CoachingExercise {
        UUID id
        string title
        string category
        string difficulty
        int xp_reward
    }

    class CoachingSession {
        UUID id
        UUID user_id
        UUID exercise_id
        float score
        int xp_earned
    }

    class KnowledgeDocument {
        UUID id
        string title
        string source_type
        string knowledge_kind
    }

    class KnowledgeChunk {
        UUID id
        UUID document_id
        text problem
        text solution
    }

    class KnowledgeTicket {
        UUID id
        string status
        string priority
        text problem
        text resolution_solution
    }

    class AgentChatSession {
        UUID id
        UUID user_id
        string role
        text content
        json sources
    }

    class TeleopServiceListing {
        UUID id
        UUID user_id
        boolean is_available
        float hourly_rate
        json languages
    }

    class ClientDirectMessage {
        UUID id
        UUID client_id
        UUID teleop_id
        string role
        text content
    }

    class DesktopSession {
        UUID id
        string machine_id
        string session_id
        string status
        boolean is_active
    }

    class UsageHistory {
        UUID id
        UUID admin_id
        UUID user_id
        string action
        json details
    }

    User "1" --> "*" VoiceSample
    VoiceSample "1" --> "0..1" VoiceAnalysis
    User "1" --> "*" CoachingSession
    CoachingExercise "1" --> "*" CoachingSession
    KnowledgeDocument "1" --> "*" KnowledgeChunk
    User "0..1" --> "*" KnowledgeTicket
    ClientProfile "0..1" --> "*" KnowledgeTicket
    ClientProfile "1" --> "*" ClientDirectMessage
    User "1" --> "*" ClientDirectMessage
    User "1" --> "0..1" TeleopServiceListing
    User "1" --> "*" AgentChatSession
    ClientProfile "1" --> "*" AgentChatSession
    User "0..1" --> "*" DesktopSession
    Admin "1" --> "*" KnowledgeDocument
    Admin "1" --> "*" UsageHistory
```

**Fig. 2.15 : Diagramme de classes global du système AI Voice**

## 2.9 Technologies et outils de développement

Le choix des technologies a été effectué selon les besoins du projet : interface moderne, backend performant, traitement audio local, communication API et possibilité d'évolution.

### 2.9.1 Frameworks de développement

**React.js** est utilisé pour développer les interfaces utilisateur de l'application web et de l'application desktop. Il permet de créer des composants réutilisables, d'organiser les pages par rôle et de rendre l'interface dynamique.

**FastAPI** est utilisé pour développer le backend de la plateforme. Il permet de créer des API rapides, bien structurées et adaptées aux échanges entre l'application web, l'application desktop et les services intelligents.

**Tauri** est utilisé pour transformer l'interface desktop en application installable. Il permet de combiner une interface web moderne avec des capacités natives du système, indispensable pour l'application de mixage et de traitement audio.

**Vite** est utilisé dans l'application desktop pour accélérer le développement frontend. Il offre un démarrage rapide du serveur de développement et une compilation efficace.

**SQLAlchemy** est utilisé dans le backend pour représenter les modèles de données et communiquer avec la base de données. Il facilite la gestion des entités comme les utilisateurs, les analyses vocales, les tickets, les documents de connaissance et les sessions desktop.

**PostgreSQL** est utilisé comme système de gestion de base de données relationnelle. Il permet de stocker les informations structurées de la plateforme de manière fiable.

**Whisper** et les bibliothèques de traitement audio sont utilisés côté backend pour la transcription, l'extraction des métriques et le calcul des scores vocaux. Le moteur audio natif de l'application desktop est développé en **Rust** afin de garantir des performances temps réel.

### 2.9.2 Outils de conception et de développement

**Visual Studio Code** est l'environnement de développement utilisé pour écrire, organiser et maintenir le code source du projet.

**Git** est utilisé pour la gestion de versions et le suivi de l'évolution du code.

**Postman** est utilisé pour tester les API du backend, vérifier les routes d'authentification, les endpoints de gestion, les tickets, les analyses vocales et les services de l'agent intelligent.

**StarUML** et **Draw.io** sont utilisés pour concevoir les diagrammes UML du projet : cas d'utilisation, séquence, classes et schémas d'architecture.

**npm** est utilisé pour installer et gérer les dépendances JavaScript des applications React, aussi bien dans la partie web que dans la partie desktop.

**Python** et l'environnement virtuel `venv` sont utilisés pour le backend FastAPI. **Rust** et **Cargo** sont utilisés dans la partie Tauri pour compiler la partie native et gérer les dépendances du moteur audio.

## 2.10 Architecture conceptuelle

L'architecture conceptuelle du projet repose sur une organisation client-serveur avec séparation claire entre les interfaces, les services métier et les données. Cette architecture facilite la maintenance, l'évolution et la communication entre les différents composants.

La solution est composée de quatre blocs principaux :

- **Application web** : utilisée par les administrateurs, managers, téléopérateurs et clients pour accéder aux fonctionnalités de gestion, de supervision, de marketplace, de tickets et d'assistance.
- **Application desktop** : utilisée principalement par les téléopérateurs pour le mixage audio, le traitement vocal local, l'enregistrement et le suivi de session.
- **Backend API** : point central qui reçoit les requêtes, applique la logique métier, communique avec la base de données et coordonne les services intelligents.
- **Base de données et services externes** : stockage des utilisateurs, analyses, tickets, documents et sessions ; intégration des services d'intelligence artificielle lorsque nécessaire.

```mermaid
flowchart TB
    subgraph Clients["Interfaces utilisateur"]
        Web["Application web React"]
        DesktopApp["Application desktop React + Tauri"]
    end

    subgraph Backend["Backend FastAPI"]
        AuthAPI["Module Authentification"]
        UserAPI["Module Utilisateurs"]
        VoiceAPI["Module Analyse vocale"]
        CoachingAPI["Module Coaching"]
        RagAPI["Module RAG / Agent"]
        TicketAPI["Module Tickets"]
        MarketplaceAPI["Module Marketplace"]
        DesktopAPI["Module Supervision Desktop"]
    end

    subgraph Data["Données et services"]
        DB["Base de données PostgreSQL"]
        Files["Stockage fichiers audio/documents"]
        AIService["Service IA / LLM"]
        AudioLocal["Traitement audio local (Rust)"]
    end

    Web --> Backend
    DesktopApp --> Backend
    DesktopApp --> AudioLocal

    AuthAPI --> DB
    UserAPI --> DB
    VoiceAPI --> DB
    VoiceAPI --> Files
    CoachingAPI --> DB
    RagAPI --> DB
    RagAPI --> AIService
    TicketAPI --> DB
    MarketplaceAPI --> DB
    DesktopAPI --> DB
```

**Fig. 2.16 : Architecture conceptuelle de la plateforme AI Voice**

Cette architecture permet de séparer clairement les responsabilités. L'interface utilisateur s'occupe de l'affichage et de l'interaction. Le backend traite la logique métier et protège les données. La base de données assure la persistance. L'application desktop ajoute une capacité locale spécifique au traitement audio, tout en restant connectée au système global lorsqu'une session en ligne est utilisée.

## 2.11 Conclusion

Dans ce chapitre, nous avons présenté la phase de préparation du projet. Nous avons identifié les quatre acteurs principaux (Administrateur, Manager, Téléopérateur, Client), défini les besoins fonctionnels et non fonctionnels, établi le backlog produit et proposé une vision globale à travers le diagramme des cas d'utilisation. Douze cas principaux et un cas inclus (Authentification) ont été identifiés, et chacun a été modélisé par un diagramme de séquence selon une représentation MVC simplifiée.

Nous avons également présenté le diagramme de classes global, les technologies et outils de développement choisis, ainsi que l'architecture conceptuelle adoptée. Le projet repose sur une architecture cohérente qui combine une application web, une application desktop, un backend API, une base de données et des services intelligents.

Ce sprint 0 constitue une base solide pour passer aux sprints de réalisation. Les chapitres suivants détailleront la conception, le développement et l'intégration progressive de chaque module : préparation locale de l'application desktop (chapitre 3), authentification (chapitre 4), administration et système d'assistance (chapitre 5), analyse vocale, coaching et supervision desktop (chapitre 6), et enfin marketplace, clients et messagerie (chapitre 8).
