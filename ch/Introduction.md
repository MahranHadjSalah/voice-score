# Introduction générale

Dans un environnement professionnel où la relation client repose largement sur la qualité de la communication orale, la voix s'impose progressivement comme un actif stratégique à mesurer, à accompagner et à valoriser. Les centres d'appels, les services de support et les plateformes de mise en relation sont aujourd'hui confrontés à un double enjeu : garantir aux clients un échange de qualité, et offrir aux téléopérateurs des outils concrets pour progresser dans leur pratique. C'est dans ce contexte que s'inscrit notre projet de fin d'études, intitulé **« Conception et réalisation de VoiceScore : une plateforme complète d'analyse vocale, d'accompagnement des téléopérateurs et de mise en relation avec les clients »**.

Ce projet propose une réponse intégrée à l'ensemble de la chaîne de valeur vocale. Il associe une application web destinée à la gestion, à la supervision et à l'exploitation des données vocales, ainsi qu'une application desktop dédiée au traitement audio local, à l'enregistrement et à l'accompagnement du téléopérateur durant son activité quotidienne. La solution mobilise des technologies modernes — FastAPI côté backend, React côté frontend, Tauri pour le poste de travail et PostgreSQL pour la persistance — combinées à des composants d'intelligence artificielle assurant la transcription, l'analyse acoustique et la recommandation d'exercices adaptés.

Le document est organisé en plusieurs chapitres, chacun consacré à une étape clé de la démarche :

**Chapitre 1 — Étude et analyse du projet**

Ce chapitre situe le projet dans son contexte général et dresse une étude de l'existant afin d'identifier les limites des solutions actuelles de suivi de la qualité vocale. Il présente ensuite la solution proposée, ses objectifs fonctionnels et techniques, ainsi que la méthodologie de gestion de projet retenue pour mener à bien sa réalisation.

**Chapitre 2 — Sprint 0 : Phase de préparation**

Ce chapitre est consacré à la phase préparatoire du projet, communément appelée Sprint 0. Il y est question de la spécification des besoins fonctionnels et non fonctionnels, de la construction du backlog produit, ainsi que du choix de l'architecture et de la pile technologique. La méthodologie agile Scrum y est adoptée pour sa flexibilité et son adaptation aux exigences évolutives du projet.

**Chapitre 3 — Sprint 1 : Préparation de l'environnement vocal local**

Ce chapitre est consacré à la mise en place de la partie locale de l'application desktop *Voice Mixer Professional*. Il décrit la conception et la réalisation des fonctionnalités de gestion du microphone, de configuration du mixeur audio, de gestion d'une musique de fond et d'enregistrement vocal. Diagrammes UML et maquettes illustrent l'ensemble de la démarche, en garantissant un environnement vocal autonome pour le téléopérateur.

**Chapitre 4 — Sprint 2 : Authentification et inscription**

Ce chapitre traite du module transversal d'authentification et d'inscription, qui conditionne l'accès aux différents espaces connectés de la plateforme. Il détaille la conception et la réalisation des fonctionnalités de connexion multi-rôles, d'inscription client, de gestion de session et de protection des routes privées. Les diagrammes de séquence et de classes y garantissent une approche structurée et sécurisée du contrôle d'identité.

**Chapitre 5 — Sprint 3 : Administration de la plateforme et système d'assistance intelligent**

Ce chapitre regroupe deux modules complémentaires : l'espace d'administration, qui permet le pilotage centralisé de la plateforme, et le système d'assistance intelligent, qui associe une base de connaissances, un agent conversationnel et un module de tickets. L'analyse, la conception et la réalisation y sont exposées de manière détaillée, et illustrées par les diagrammes UML correspondants.

**Chapitre 6 — Sprint 4 : Analyse vocale, coaching et supervision desktop en temps réel**

Ce chapitre rassemble les modules les plus représentatifs de la promesse métier du projet. Il y est présenté l'analyse vocale, le programme de coaching destiné au téléopérateur, l'application desktop connectée et le poste de supervision en temps réel offert à l'encadrement. L'ensemble est modélisé à travers les cas d'utilisation, les diagrammes de séquence et le diagramme de classes consolidé, puis traduit en interfaces fonctionnelles.

**Chapitre 7 — Sprint 5 : Marketplace, clients et messagerie**

Ce chapitre est consacré à l'ouverture de la plateforme vers les clients professionnels à travers un véritable espace marketplace. Il décrit la conception et la réalisation du catalogue d'offres, de l'annuaire des téléopérateurs, de l'agent intelligent destiné aux clients et de la messagerie directe. Les diagrammes UML illustrent la démarche, et le sprint vient finaliser un parcours allant de la découverte du service jusqu'à la mise en relation effective.

Enfin, le rapport se referme sur une **conclusion générale**, dans laquelle nous revenons sur l'ensemble des fonctionnalités livrées, sur les choix techniques structurants ainsi que sur les perspectives d'évolution envisageables pour la plateforme **VoiceScore**.
