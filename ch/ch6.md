# Chapitre 6

## SPRINT 4 : ANALYSE VOCALE, COACHING ET SUPERVISION DESKTOP EN TEMPS RÉEL

## 6.1 Introduction

Ce dernier sprint marque une étape déterminante dans la trajectoire de notre projet de fin d'études : il rassemble, autour de la voix, les fonctionnalités qui donnent à la plateforme **VoiceScore** sa pleine dimension métier. La voix y est successivement écoutée, mesurée, expliquée et travaillée, puis suivie en direct dans le contexte réel du poste de travail. Ce traitement complet répond à un besoin fort exprimé par les centres d'appels, à savoir disposer d'outils qui dépassent le simple enregistrement pour offrir une véritable lecture qualitative de l'activité vocale.

Les fonctionnalités abordées dans ce chapitre se déploient selon deux axes complémentaires. Le premier axe accompagne le téléopérateur dans une démarche d'amélioration continue, en lui restituant une évaluation détaillée de ses prises de parole et en lui proposant un programme d'entraînement adapté à ses besoins. Le second axe s'adresse à l'encadrement : il met à sa disposition une application desktop connectée et un poste de supervision permettant de suivre l'activité en temps réel et de veiller à la conformité des échanges. Dans la suite, nous détaillerons la planification du sprint, l'analyse des besoins, la conception des diagrammes UML ainsi que la réalisation des interfaces correspondantes.

## 6.2 Backlog du sprint 4

Le tableau ci-dessous décrit le backlog du sprint 4 :

**Tab. 6.0 : Backlog du sprint 4**

| ID | Thème | User Story | Priorité |
| --- | --- | --- | --- |
| 1 | Envoi d'un échantillon vocal | En tant que téléopérateur, je veux envoyer un fichier audio afin de lancer une analyse vocale. | Haute |
| 2 | Validation du fichier | En tant que système, je veux vérifier le format et la taille du fichier afin d'éviter les fichiers invalides. | Haute |
| 3 | Extraction des métriques | En tant que système, je veux extraire les métriques vocales afin d'évaluer la qualité de la voix. | Haute |
| 4 | Restitution des scores | En tant que téléopérateur, je veux obtenir des scores clairs et des recommandations afin de comprendre mon niveau. | Haute |
| 5 | Historique des analyses | En tant que téléopérateur, je veux consulter mes anciennes analyses afin de suivre mon évolution. | Moyenne |
| 6 | Accès au catalogue d'exercices | En tant que téléopérateur, je veux accéder à des exercices adaptés afin d'améliorer ma voix. | Haute |
| 7 | Recommandation d'exercices | En tant que système, je veux recommander des exercices selon la dernière analyse. | Haute |
| 8 | Suivi de la progression | En tant que téléopérateur, je veux suivre mes XP, mes sessions et mon niveau de maîtrise. | Moyenne |
| 9 | Coaching interactif | En tant que téléopérateur, je veux m'entraîner avec un coach vocal interactif. | Moyenne |
| 10 | Démarrage de l'application desktop | En tant que téléopérateur, je veux démarrer l'application desktop et m'y authentifier afin d'utiliser le mixer connecté. | Haute |
| 11 | Création de session desktop | En tant que système, je veux identifier la machine et créer une session afin de suivre l'utilisation. | Haute |
| 12 | Signal de présence | En tant que système, je veux envoyer un heartbeat régulier afin de signaler la présence du poste. | Haute |
| 13 | Configuration audio | En tant que téléopérateur, je veux configurer le mixer, le DSP et les périphériques audio. | Haute |
| 14 | Transcription en direct | En tant que téléopérateur, je veux transcrire la voix pendant l'appel et la transmettre au backend. | Haute |
| 15 | Suivi des sessions actives | En tant qu'administrateur, je veux consulter les sessions actives et les téléopérateurs en appel. | Haute |
| 16 | Consultation des transcriptions | En tant qu'administrateur, je veux lire et exporter la transcription d'une session. | Moyenne |
| 17 | Définition des règles | En tant qu'administrateur, je veux configurer des règles de détection de contenu sensible. | Haute |
| 18 | Consultation des alertes | En tant qu'administrateur, je veux consulter les alertes déclenchées par les règles. | Haute |
| 19 | Diffusion temps réel | En tant que système, je veux diffuser les événements par WebSocket afin d'actualiser l'interface sans rechargement. | Haute |

## 6.3 Analyse

La démarche d'analyse adoptée dans ce sprint vise à formaliser les attentes des deux populations qui interagiront quotidiennement avec les modules présentés. D'un côté, le téléopérateur attend de la plateforme qu'elle l'aide à mieux se connaître et à se perfectionner, à travers des indicateurs lisibles et un parcours d'entraînement cohérent. De l'autre, l'administrateur attend des outils de pilotage capables de lui restituer fidèlement l'activité du terrain et de l'alerter lorsqu'un échange s'écarte des règles définies.

Pour répondre à cette double exigence, nous avons identifié cinq cas d'utilisation principaux ainsi qu'un cas inclus, regroupés autour de deux acteurs. Cette identification a précédé la formalisation graphique et textuelle qui constitue le cœur de la présente section. Le diagramme des cas d'utilisation présenté ci-après synthétise les interactions entre les acteurs et le système, tandis que les descriptions textuelles qui le suivent détaillent, pour chaque cas, le scénario nominal, les variantes prises en compte et les conditions de réalisation. Ces éléments serviront de référence directe aux diagrammes de séquence présentés dans la section de conception.

### 6.3.1 Diagramme des cas d'utilisation sprint 4

Le diagramme suivant représente les cas d'utilisation du sprint. Deux acteurs sont concernés — administrateur et téléopérateur — autour de cinq cas principaux. Un cas inclus (`<<include>>`) vient enrichir le scénario d'utilisation de l'application en ligne en modélisant le sous-processus d'authentification du poste de travail.

```mermaid
flowchart LR
    Admin(["Administrateur"])
    Teleop(["Téléopérateur"])

    subgraph Plateforme["Plateforme Global"]
        UC1(("Superviser les sessions actives"))
        UC2(("Configurer les règles de détection"))
        UC3(("Utiliser l'application en ligne"))
        UC4(("Suivre le programme de coaching"))
        UC5(("Analyser un échantillon vocal"))
        Auth(("Authentification"))
    end

    Admin --- UC1
    Admin --- UC2
    Teleop --- UC3
    Teleop --- UC4
    Teleop --- UC5

    UC3 -.->|<<include>>| Auth
```

**Fig. 6.1 : Diagramme des cas d'utilisation sprint 4**

### 6.3.2 Description textuelle des cas d'utilisation

**Description textuelle du cas d'utilisation « Superviser les sessions actives »**

**Tab. 6.1 : Description textuelle du cas d'utilisation « Superviser les sessions actives »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Superviser les sessions actives |
| Acteur | Administrateur |
| Résumé | L'administrateur observe en temps réel les sessions desktop, les téléopérateurs en appel et les transcriptions diffusées. |
| Pré-condition | L'administrateur est authentifié avec un rôle autorisé. |
| Scénario nominal | 1. L'administrateur ouvre la page de supervision desktop.<br>2. Le frontend charge les sessions, les machines actives et les appels en cours.<br>3. Un canal temps réel est ouvert avec le jeton administrateur.<br>4. Le backend valide le rôle.<br>5. Les changements de statut et les segments sont diffusés en continu.<br>6. L'interface actualise les cartes des téléopérateurs et affiche les alertes. |
| Enchaînements alternatifs | Si le jeton est invalide, le canal temps réel est fermé. Si le canal est interrompu, l'administrateur peut recharger l'état complet via une requête HTTP. |
| Post conditions | L'administrateur dispose d'une vision actualisée de l'activité desktop. |

**Description textuelle du cas d'utilisation « Configurer les règles de détection »**

**Tab. 6.2 : Description textuelle du cas d'utilisation « Configurer les règles de détection »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Configurer les règles de détection |
| Acteur | Administrateur |
| Résumé | L'administrateur définit les expressions ou catégories à surveiller dans les transcriptions des appels. |
| Pré-condition | L'administrateur est authentifié. |
| Scénario nominal | 1. L'administrateur ouvre le panneau de gestion des règles.<br>2. Il saisit une expression ou choisit une catégorie sensible.<br>3. Il ajoute une description optionnelle.<br>4. Le backend vérifie que le contenu n'est pas vide.<br>5. Une règle de détection est créée ou réactivée.<br>6. Les segments récents sont également analysés selon la nouvelle règle.<br>7. La liste des règles est actualisée. |
| Enchaînements alternatifs | Si une règle identique existe déjà, elle est réactivée. Si le contenu est vide, l'opération est refusée. |
| Post conditions | La règle est disponible pour la détection automatique. |

**Description textuelle du cas d'utilisation « Utiliser l'application en ligne »**

**Tab. 6.3 : Description textuelle du cas d'utilisation « Utiliser l'application en ligne »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Utiliser l'application en ligne |
| Acteur | Téléopérateur |
| Résumé | Le téléopérateur lance l'application desktop *Voice Mixer Professional*, s'authentifie, puis utilise les fonctionnalités connectées (mixer, transcription en direct, mise à jour de statut). Ce cas inclut « Authentification ». |
| Pré-condition | L'application desktop est installée sur le poste du téléopérateur. |
| Scénario nominal | 1. Le téléopérateur lance l'application.<br>2. L'application charge ou génère un identifiant de machine, puis un identifiant de session.<br>3. Une session desktop est créée côté backend avec le statut « en ligne ».<br>4. Le téléopérateur déclenche le cas inclus « Authentification » pour associer la session à son compte.<br>5. L'envoi périodique du signal de présence démarre.<br>6. Pendant un appel, le moteur local transcrit la voix et transmet les segments au backend.<br>7. Le statut de la session évolue automatiquement selon l'activité. |
| Enchaînements alternatifs | Si le backend est inaccessible, le mixer reste utilisable en mode local. Si la session est inexistante au moment de l'authentification, le backend demande de la créer d'abord. |
| Post conditions | La session desktop est active, associée au téléopérateur et alimente la supervision en temps réel. |

**Description textuelle du cas d'utilisation inclus « Authentification »**

**Tab. 6.4 : Description textuelle du cas d'utilisation inclus « Authentification »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Authentification |
| Acteur | Téléopérateur (déclenché depuis « Utiliser l'application en ligne ») |
| Résumé | Le téléopérateur fournit ses identifiants depuis le desktop afin de rattacher sa session à son compte utilisateur. |
| Pré-condition | Une session desktop existe et le téléopérateur possède un compte valide. |
| Scénario nominal | 1. Le téléopérateur saisit son email et son mot de passe.<br>2. L'application demande un jeton au backend.<br>3. L'identifiant de session et l'identifiant de machine sont envoyés.<br>4. Le backend vérifie les identifiants et la session.<br>5. La session est associée à l'utilisateur.<br>6. Les sessions concurrentes du même utilisateur sont désactivées.<br>7. Un événement d'authentification est diffusé aux superviseurs. |
| Enchaînements alternatifs | Identifiants invalides : accès refusé. Session inexistante : le backend demande de démarrer une session d'abord. |
| Post conditions | La session desktop est liée au compte du téléopérateur. |

**Description textuelle du cas d'utilisation « Suivre le programme de coaching »**

**Tab. 6.5 : Description textuelle du cas d'utilisation « Suivre le programme de coaching »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Suivre le programme de coaching |
| Acteur | Téléopérateur |
| Résumé | Le téléopérateur consulte les exercices recommandés, les exécute et suit sa progression (XP, série, niveau de maîtrise). |
| Pré-condition | Le téléopérateur est authentifié. |
| Scénario nominal | 1. Le téléopérateur ouvre la page de coaching.<br>2. Le système charge les exercices actifs, la progression utilisateur et la dernière analyse vocale.<br>3. Le service de coaching construit les recommandations.<br>4. Le téléopérateur démarre un exercice puis le termine.<br>5. Le système calcule un score et les XP gagnés.<br>6. La progression et les statistiques sont mises à jour.<br>7. Une session de coaching est enregistrée. |
| Enchaînements alternatifs | Si aucune analyse n'existe encore, des exercices de base sont recommandés par défaut. Si l'exercice est introuvable, l'opération est refusée. |
| Post conditions | La progression du téléopérateur est mise à jour et un feedback est restitué. |

**Description textuelle du cas d'utilisation « Analyser un échantillon vocal »**

**Tab. 6.6 : Description textuelle du cas d'utilisation « Analyser un échantillon vocal »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Analyser un échantillon vocal |
| Acteur | Téléopérateur |
| Résumé | Le téléopérateur envoie un échantillon audio afin d'obtenir une analyse complète (transcription, métriques, scores, recommandations). |
| Pré-condition | Le téléopérateur est authentifié et dispose d'un fichier audio valide. |
| Scénario nominal | 1. Le téléopérateur ouvre la page d'analyse.<br>2. Il sélectionne ou enregistre un fichier audio.<br>3. Le backend vérifie l'extension et la taille.<br>4. Le fichier est sauvegardé et un échantillon est créé.<br>5. Le moteur d'analyse transcrit l'audio et extrait les métriques.<br>6. Les scores et les recommandations sont calculés.<br>7. Une analyse est persistée en base.<br>8. Le frontend affiche les scores, la transcription et les recommandations. |
| Enchaînements alternatifs | Format refusé ou taille dépassée : l'envoi est rejeté. Erreur du moteur d'analyse : l'échantillon est conservé et un message d'erreur est retourné. |
| Post conditions | Une analyse vocale est disponible dans l'historique du téléopérateur. |

## 6.4 Conception

Dans cette section, nous présentons les différents diagrammes de séquence détaillés utilisés lors du quatrième sprint. Chaque cas d'utilisation est représenté par un diagramme qui décrit les interactions entre les acteurs, les composants frontend (interfaces React et application Tauri), les routes du backend FastAPI et la base de données PostgreSQL, en explicitant les enchaînements alternatifs et les sous-processus inclus.

**Diagramme de séquence « Superviser les sessions actives »**

Ce diagramme de séquence décrit le processus de supervision des sessions desktop par l'administrateur, en combinant un chargement initial par requête HTTP et une diffusion continue des événements via le canal temps réel.

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder à la supervision
    View->>Controller: 2 : Demander l'état des sessions
    Controller->>Model: 3 : Charger sessions, machines et appels
    Model->>DB: 4 : SELECT données desktop
    DB-->>Model: 5 : Données consolidées
    Model-->>Controller: 6 : État initial
    Controller-->>View: 7 : Données préparées
    View-->>Admin: 8 : Afficher les sessions actives

    View->>Controller: 9 : Ouvrir le canal temps réel
    Controller->>Model: 10 : Vérifier le rôle
    Model-->>Controller: 11 : Accès autorisé
    Controller-->>View: 12 : Canal ouvert

    loop Événements temps réel
        Model->>Controller: 13 : Diffuser un événement
        Controller-->>View: 14 : Mettre à jour l'état
        View-->>Admin: 15 : Actualiser les cartes et alertes
    end

    alt Canal interrompu
        View->>Controller: 16 : Recharger l'état complet
        Controller->>Model: 17 : Recharger les données
        Model->>DB: 18 : SELECT données desktop
        DB-->>Model: 19 : Données
        Model-->>Controller: 20 : Données
        Controller-->>View: 21 : État rafraîchi
        View-->>Admin: 22 : Afficher l'état actualisé
    end
```

**Fig. 6.2 : Diagramme de séquence « Superviser les sessions actives »**

**Diagramme de séquence « Configurer les règles de détection »**

Ce diagramme de séquence décrit le processus de définition des règles de détection de contenu sensible par l'administrateur dans le système.

```mermaid
sequenceDiagram
    actor Admin as :Administrateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Admin,DB: ref : Authentification

    Admin->>View: 1 : Accéder au panneau des règles
    View->>Controller: 2 : Demander les règles existantes
    Controller->>Model: 3 : Charger les règles
    Model->>DB: 4 : SELECT règles actives
    DB-->>Model: 5 : Liste des règles
    Model-->>Controller: 6 : Données
    Controller-->>View: 7 : Liste préparée
    View-->>Admin: 8 : Afficher les règles

    opt Ajouter une règle
        Admin->>View: 9 : Saisir l'expression ou la catégorie
        View->>Controller: 10 : Envoyer la nouvelle règle
        Controller->>Model: 11 : Valider et enregistrer
        alt Contenu vide
            Model-->>Controller: 12 : Erreur
            Controller-->>View: 13 : Message d'erreur
            View-->>Admin: 14 : Afficher l'erreur
        else Contenu valide
            Model->>DB: 12 : INSERT ou UPDATE règle
            DB-->>Model: 13 : Confirmation
            Model->>DB: 14 : Re-scanner les segments récents
            Model-->>Controller: 15 : Règle enregistrée
            Controller-->>View: 16 : Succès
            View-->>Admin: 17 : Règle ajoutée
        end
    end

    opt Modifier ou supprimer une règle
        Admin->>View: 18 : Sélectionner la règle et appliquer l'action
        View->>Controller: 19 : Envoyer la modification ou la suppression
        Controller->>Model: 20 : Mettre à jour la règle
        Model->>DB: 21 : UPDATE / DELETE règle
        DB-->>Model: 22 : Confirmation
        Model-->>Controller: 23 : Opération effectuée
        Controller-->>View: 24 : Succès
        View-->>Admin: 25 : Liste actualisée
    end
```

**Fig. 6.3 : Diagramme de séquence « Configurer les règles de détection »**

**Diagramme de séquence « Utiliser l'application en ligne »**

Ce diagramme de séquence décrit le cycle de vie d'une session de travail desktop, depuis le démarrage de l'application jusqu'à la fin d'un appel, en intégrant le signal de présence périodique et la transmission des segments transcrits.

```mermaid
sequenceDiagram
    actor Teleop as :Téléopérateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Teleop->>View: 1 : Lancer l'application desktop
    View->>View: 2 : Charger ou générer machine_id et session_id
    View->>Controller: 3 : Démarrer la session
    Controller->>Model: 4 : Créer la session desktop
    Model->>DB: 5 : INSERT DesktopSession (online)
    DB-->>Model: 6 : Confirmation
    Model-->>Controller: 7 : Session créée
    Controller-->>View: 8 : Session active
    View-->>Teleop: 9 : Afficher l'écran de connexion

    Note over Teleop,DB: ref : Authentification

    opt Heartbeat périodique
        loop Toutes les 30 secondes
            View->>Controller: 10 : Envoyer un heartbeat
            Controller->>Model: 11 : Mettre à jour la présence
            Model->>DB: 12 : UPDATE last_ping
            DB-->>Model: 13 : OK
            Model-->>Controller: 14 : OK
            Controller-->>View: 15 : Heartbeat confirmé
        end
    end

    opt Appel et transcription en direct
        Teleop->>View: 16 : Démarrer un appel
        View->>Controller: 17 : Mettre à jour le statut (in_call)
        Controller->>Model: 18 : UPDATE session
        Model->>DB: 19 : UPDATE statut
        loop Pour chaque segment transcrit
            View->>Controller: 20 : Envoyer le segment
            Controller->>Model: 21 : Enregistrer et analyser
            Model->>DB: 22 : INSERT transcription
            Model->>DB: 23 : Appliquer les règles de détection
            alt Contenu sensible détecté
                Model->>DB: 24 : INSERT alerte
                Model-->>Controller: 25 : Alerte diffusée
            end
            Model-->>Controller: 26 : Segment enregistré
            Controller-->>View: 27 : Accusé de réception
        end
        Teleop->>View: 28 : Terminer l'appel
        View->>Controller: 29 : Mettre à jour le statut (online)
        Controller->>Model: 30 : UPDATE session
        Model->>DB: 31 : UPDATE statut
    end
```

**Fig. 6.4 : Diagramme de séquence « Utiliser l'application en ligne »**

**Diagramme de séquence « Authentification » (cas inclus)**

Ce diagramme de séquence décrit le sous-processus d'authentification du poste de travail, déclenché par le cas « Utiliser l'application en ligne » afin de rattacher une session desktop à un compte utilisateur.

```mermaid
sequenceDiagram
    actor Teleop as :Téléopérateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Teleop->>View: 1 : Saisir email et mot de passe
    View->>Controller: 2 : Envoyer les identifiants et la session
    Controller->>Model: 3 : Vérifier les identifiants
    Model->>DB: 4 : SELECT utilisateur par email
    DB-->>Model: 5 : Résultat

    alt Identifiants invalides
        Model-->>Controller: 6 : Échec
        Controller-->>View: 7 : Message d'erreur
        View-->>Teleop: 8 : Afficher l'erreur
    else Identifiants valides
        Model->>DB: 6 : Vérifier la session desktop
        DB-->>Model: 7 : Session trouvée
        Model->>DB: 8 : Associer user_id à la session
        Model->>DB: 9 : Désactiver les sessions concurrentes
        DB-->>Model: 10 : Confirmation
        Model-->>Controller: 11 : Jeton et profil
        Controller-->>View: 12 : Authentification réussie
        View-->>Teleop: 13 : Accès aux fonctions connectées
    end
```

**Fig. 6.5 : Diagramme de séquence « Authentification » (cas inclus)**

**Diagramme de séquence « Suivre le programme de coaching »**

Ce diagramme de séquence décrit le processus de suivi du programme de coaching par le téléopérateur, depuis la consultation des recommandations jusqu'à la validation d'un exercice et la mise à jour de sa progression.

```mermaid
sequenceDiagram
    actor Teleop as :Téléopérateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Teleop,DB: ref : Authentification

    Teleop->>View: 1 : Accéder à la page de coaching
    View->>Controller: 2 : Demander l'aperçu
    Controller->>Model: 3 : Charger exercices, progression et dernière analyse
    Model->>DB: 4 : SELECT données coaching
    DB-->>Model: 5 : Données
    Model-->>Controller: 6 : Recommandations construites
    Controller-->>View: 7 : Aperçu préparé
    View-->>Teleop: 8 : Afficher XP, exercices et sessions

    opt Démarrer un exercice
        Teleop->>View: 9 : Sélectionner un exercice
        View->>Controller: 10 : Démarrer l'exercice
        Controller->>Model: 11 : Mettre à jour la progression
        Model->>DB: 12 : UPDATE progression
        Model-->>Controller: 13 : Exercice démarré
        Controller-->>View: 14 : Confirmation
        View-->>Teleop: 15 : Afficher les consignes
    end

    opt Terminer un exercice
        Teleop->>View: 16 : Terminer l'exercice
        View->>Controller: 17 : Envoyer le résultat
        Controller->>Model: 18 : Calculer score et XP
        alt Exercice introuvable
            Model-->>Controller: 19 : Erreur
            Controller-->>View: 20 : Message d'erreur
            View-->>Teleop: 21 : Afficher l'erreur
        else Exercice valide
            Model->>DB: 19 : UPDATE progression
            Model->>DB: 20 : INSERT session de coaching
            DB-->>Model: 21 : Confirmation
            Model-->>Controller: 22 : Feedback et nouvelle progression
            Controller-->>View: 23 : Résultat préparé
            View-->>Teleop: 24 : Afficher le feedback et les XP gagnés
        end
    end
```

**Fig. 6.6 : Diagramme de séquence « Suivre le programme de coaching »**

**Diagramme de séquence « Analyser un échantillon vocal »**

Ce diagramme de séquence décrit le processus complet d'analyse d'un échantillon vocal, depuis la validation du fichier reçu jusqu'à la restitution des scores et des recommandations au téléopérateur.

```mermaid
sequenceDiagram
    actor Teleop as :Téléopérateur
    participant View
    participant Controller
    participant Model
    participant DB as Database

    Note over Teleop,DB: ref : Authentification

    Teleop->>View: 1 : Accéder à la page d'analyse
    View-->>Teleop: 2 : Afficher la zone d'envoi
    Teleop->>View: 3 : Sélectionner un fichier audio
    View->>Controller: 4 : Envoyer le fichier
    Controller->>Model: 5 : Vérifier le format et la taille

    alt Fichier invalide
        Model-->>Controller: 6 : Erreur
        Controller-->>View: 7 : Message d'erreur
        View-->>Teleop: 8 : Afficher l'erreur
    else Fichier valide
        Model->>DB: 6 : INSERT VoiceSample
        DB-->>Model: 7 : Échantillon enregistré
        Model->>Model: 8 : Transcrire et extraire les métriques
        Model->>Model: 9 : Calculer scores et recommandations
        Model->>DB: 10 : INSERT VoiceAnalysis
        DB-->>Model: 11 : Confirmation
        Model-->>Controller: 12 : Résultat complet
        Controller-->>View: 13 : Analyse préparée
        View-->>Teleop: 14 : Afficher scores, transcription et recommandations
    end
```

**Fig. 6.7 : Diagramme de séquence « Analyser un échantillon vocal »**

## 6.5 Diagramme de classes sprint 4

Le diagramme de classes du sprint rassemble les principales entités et composants manipulés par les modules de voix, de coaching, d'application desktop et de supervision. Il modélise les pages frontend React, l'application Tauri, les routers et services FastAPI ainsi que les entités persistées en base PostgreSQL, en explicitant les relations qu'entretiennent ces classes au sein de la plateforme.

```mermaid
classDiagram
    class TeleopAnalyzePage {
        File audioFile
        object analysis
        uploadAudio()
        displayResult()
    }

    class TeleopCoachingPage {
        object overview
        loadOverview()
        startExercise()
        completeExercise()
    }

    class VoiceMixerApp {
        string machine_id
        string session_id
        startSession()
        sendHeartbeat()
        configureMixer()
        startCall()
        endCall()
    }

    class AdminDesktopUsagePage {
        list sessions
        list active_machines
        list live_agents
        list detections
        openWebSocket()
        manageRules()
    }

    class UserRouter {
        upload_and_analyze()
        get_my_analyses()
        get_coaching_overview()
        start_coaching_exercise()
        complete_coaching_exercise()
    }

    class DesktopRouter {
        start_session()
        heartbeat()
        auth_session()
        update_status()
        post_transcript_chunk()
        list_sessions()
        live_agents()
        manage_fraud_rules()
        websocket_monitor()
    }

    class VoiceAnalyzer {
        analyze()
        transcribe_with_words()
        extract_features()
        compute_scores()
        generate_recommendations()
    }

    class CoachingService {
        build_recommendations()
        derive_score()
        build_feedback()
    }

    class FraudDetectionService {
        scan_segment()
        apply_rules()
    }

    class VoiceSample {
        UUID id
        UUID user_id
        string filename
        string file_path
        float duration_seconds
    }

    class VoiceAnalysis {
        UUID id
        UUID sample_id
        UUID user_id
        text transcription
        string emotion
        float speech_rate
        float overall_score
        float clarity_score
        float call_center_score
        json recommendations
    }

    class CoachingExercise {
        UUID id
        string slug
        string title
        string category
        string difficulty
        int xp_reward
    }

    class UserCoachingProgress {
        UUID id
        UUID user_id
        UUID exercise_id
        string status
        int times_completed
        int total_xp_earned
    }

    class CoachingSession {
        UUID id
        UUID user_id
        UUID exercise_id
        UUID analysis_id
        float score
        int xp_earned
    }

    class DesktopSession {
        UUID id
        string machine_id
        string session_id
        datetime started_at
        boolean is_active
        UUID user_id
        string status
        datetime last_ping
    }

    class DesktopHeartbeat {
        UUID id
        string machine_id
        boolean is_running
        datetime timestamp
    }

    class LiveCallTranscript {
        UUID id
        string session_id
        UUID user_id
        int chunk_index
        text chunk_text
        string speaker
        float confidence
    }

    class DesktopFraudRule {
        UUID id
        string phrase
        text description
        boolean is_active
        UUID created_by
    }

    class DesktopFraudDetection {
        UUID id
        UUID rule_id
        UUID transcript_id
        string session_id
        UUID user_id
        string matched_text
        datetime detected_at
    }

    class User {
        UUID id
        string first_name
        string last_name
        string email
        string role
    }

    class Admin {
        UUID id
        string first_name
        string last_name
        string email
    }

    TeleopAnalyzePage --> UserRouter
    TeleopCoachingPage --> UserRouter
    VoiceMixerApp --> DesktopRouter
    AdminDesktopUsagePage --> DesktopRouter
    UserRouter --> VoiceAnalyzer
    UserRouter --> CoachingService
    DesktopRouter --> FraudDetectionService
    VoiceSample "1" --> "0..1" VoiceAnalysis
    User "1" --> "*" VoiceSample
    User "1" --> "*" VoiceAnalysis
    CoachingExercise "1" --> "*" UserCoachingProgress
    CoachingExercise "1" --> "*" CoachingSession
    VoiceAnalysis "0..1" --> "*" CoachingSession
    User "1" --> "*" DesktopSession
    DesktopSession "1" --> "*" LiveCallTranscript
    DesktopSession "1" --> "*" DesktopHeartbeat
    Admin "1" --> "*" DesktopFraudRule
    DesktopFraudRule "1" --> "*" DesktopFraudDetection
    LiveCallTranscript "1" --> "*" DesktopFraudDetection
```

**Fig. 6.8 : Diagramme de classes sprint 4**

## 6.6 Réalisation

La phase de réalisation a permis de transformer les éléments de modélisation présentés précédemment en interfaces concrètes et services opérationnels. Les écrans présentés dans la suite illustrent la traduction visuelle des cas d'utilisation, du point de vue du téléopérateur comme de celui de l'administrateur, et témoignent de la cohérence d'ensemble du dispositif livré.

**Interface « Analyse d'un échantillon vocal »**

Cette interface concrétise le premier volet du sprint en proposant au téléopérateur une expérience d'évaluation vocale guidée. Une zone d'envoi accueille l'échantillon audio, à la suite de quoi un retour visuel synthétise les résultats produits par le moteur d'analyse : transcription, indicateurs détaillés et scores normalisés sont organisés de manière à rendre immédiatement compréhensibles les forces et les axes de progression de la prise de parole évaluée. Des recommandations rédigées en langage clair viennent compléter cette restitution.

**Fig. 6.9 : Interface « Analyse d'un échantillon vocal »**

**Interface « Programme de coaching »**

Cette interface matérialise la dimension d'accompagnement de la plateforme. Elle restitue à l'utilisateur les exercices recommandés en lien avec ses dernières analyses et lui propose un suivi structuré de sa progression à travers des indicateurs ludiques et motivants. Une session de coaching interactive permet par ailleurs au téléopérateur d'échanger ponctuellement avec un assistant dédié, qui formule un retour personnalisé et propose la prochaine étape du parcours, renforçant ainsi la régularité et l'autonomie de l'entraînement.

**Fig. 6.10 : Interface « Programme de coaching »**

**Interface « Application desktop *Voice Mixer Professional* »**

L'application desktop incarne l'extension de la plateforme vers le poste de travail du téléopérateur. Conçue pour fonctionner aussi bien en autonomie qu'en mode connecté, elle conserve un accès complet aux contrôles audio en l'absence du serveur et active des fonctionnalités additionnelles lorsque la connexion est disponible : ouverture d'une session de travail, mise à jour du statut, transmission des transcriptions et accès direct aux modules d'analyse et de coaching depuis le même environnement.

**Fig. 6.11 : Interface « Application desktop *Voice Mixer Professional* »**

**Interface « Supervision des sessions actives »**

Cette interface offre à l'administrateur une vision consolidée et vivante de l'activité du terrain. Les sessions ouvertes, les postes connectés, les téléopérateurs en ligne ainsi que les segments de conversation les plus récents y sont restitués de manière synthétique. L'écran combine un chargement initial assurant une vue stabilisée de la situation avec une mise à jour continue des événements, garantissant à l'administrateur un suivi fiable et réactif des opérations en cours.

**Fig. 6.12 : Interface « Supervision des sessions actives »**

**Interface « Configuration des règles de détection »**

Cette interface complète le poste de supervision en y intégrant un véritable outil de pilotage qualité. L'administrateur y définit les expressions ou catégories devant faire l'objet d'une vigilance particulière, organise les règles existantes et suit les alertes générées par leur application. Toute nouvelle règle est également confrontée aux échanges les plus récents afin de mettre en lumière d'éventuelles correspondances passées, contribuant ainsi à la mission de contrôle et de prévention attendue par l'encadrement.

**Fig. 6.13 : Interface « Configuration des règles de détection »**

## 6.7 Conclusion

Le quatrième sprint achève la trajectoire fonctionnelle de notre projet en couvrant les volets les plus représentatifs de la promesse initiale faite à l'utilisateur : faire de la voix un objet observable, accompagné et maîtrisé. La démarche méthodologique adoptée tout au long de ce chapitre — formalisation des besoins, modélisation UML, conception détaillée puis réalisation des interfaces — a permis de produire un ensemble cohérent, intégré aux modules livrés dans les sprints précédents.

Au-delà de la technicité des modules présentés, ce sprint apporte une réelle valeur métier. L'analyse vocale et le coaching équipent le téléopérateur d'outils objectivés pour progresser, tandis que l'application desktop et la supervision en temps réel renforcent la capacité de l'encadrement à accompagner ses équipes et à garantir la qualité des échanges. En cela, le sprint constitue une réponse concrète aux enjeux de performance et de conformité qui caractérisent les métiers de la relation client. La fermeture de ce quatrième sprint ouvre désormais la voie à la conclusion générale du rapport, dans laquelle nous reviendrons sur l'ensemble des livrables, sur les enseignements tirés de l'expérience et sur les perspectives d'évolution envisageables pour la plateforme.
