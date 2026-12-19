# Chapitre 1 : Étude et analyse du projet

## Introduction

Dans ce premier chapitre, nous présentons le contexte général de notre projet de fin d'études, ainsi que les raisons qui ont motivé sa réalisation. Le projet consiste à concevoir et développer une solution numérique complète dédiée à l'amélioration de la qualité vocale, au suivi des téléopérateurs et à l'assistance intelligente des utilisateurs.

La solution proposée n'est pas limitée à une seule application. Elle regroupe deux parties complémentaires qui travaillent ensemble dans le même environnement fonctionnel : une application web destinée à la gestion, à la supervision et à l'exploitation des données, et une application desktop destinée au traitement vocal local, à l'analyse audio et à l'accompagnement du téléopérateur pendant son travail.

Ce chapitre expose d'abord le cadre du projet, puis présente une étude de l'existant afin d'identifier les limites des solutions actuelles. Ensuite, nous proposons notre solution et nous détaillons ses principaux branchements de gestion, d'organisation et techniques. Enfin, nous présentons la méthodologie de gestion de projet adoptée pour mener à bien la réalisation de cette plateforme.

## Présentation générale

Le développement des services numériques a fortement transformé les méthodes de travail dans les centres d'appels, les services clients et les plateformes de support. Aujourd'hui, la qualité de la communication vocale représente un élément essentiel dans la satisfaction des clients. Une voix claire, stable et professionnelle permet de mieux transmettre l'information, de réduire les malentendus et d'améliorer l'expérience globale de l'utilisateur.

Cependant, dans plusieurs environnements professionnels, le suivi de la qualité vocale reste encore limité. Les responsables disposent souvent de peu d'outils pour mesurer objectivement la performance vocale des téléopérateurs, suivre leur progression ou leur proposer des exercices adaptés. De leur côté, les téléopérateurs ne disposent pas toujours d'un outil simple leur permettant d'améliorer leur voix, de réduire le bruit, d'enregistrer leurs essais ou d'obtenir un retour intelligent sur leur manière de communiquer.

Notre projet vise donc à répondre à ce besoin à travers une solution unifiée appelée **VoiceScore / AI Voice**, composée d'une plateforme web et d'une application desktop. L'objectif est de fournir un environnement complet qui combine la gestion administrative, l'analyse vocale, le coaching, la gestion des tickets, le suivi des utilisateurs, l'assistance par agent intelligent et le traitement audio local.

## Cadre de projet

Dans le cadre de notre projet de fin d'études, nous avons conçu et développé une plateforme de gestion et d'amélioration de la performance vocale destinée aux téléopérateurs, aux responsables et aux clients. Le projet s'inscrit dans le domaine des technologies web, de l'intelligence artificielle et du traitement du signal audio.

Le système est organisé autour de deux applications principales :

- Une **application web** qui permet aux administrateurs et aux managers de gérer les utilisateurs, suivre les analyses vocales, consulter les tableaux de bord, gérer la base de connaissances, traiter les tickets et superviser l'utilisation de la solution.
- Une **application desktop** qui permet au téléopérateur de travailler sur sa voix localement, d'utiliser un mixeur audio, d'appliquer des réglages comme la réduction de bruit, l'égalisation, la compression et l'enregistrement vocal, puis d'accéder aux fonctionnalités connectées comme l'analyse, le coaching et l'historique.

Ces deux parties appartiennent au même projet et se complètent. L'application web représente la partie centralisée de gestion et d'administration, tandis que l'application desktop représente la partie opérationnelle utilisée directement dans l'environnement de travail vocal.

## Étude de l'existant

Dans les centres d'appels et les services de relation client, le contrôle de la qualité vocale repose souvent sur des méthodes classiques. Les responsables écoutent des enregistrements, donnent des remarques générales et évaluent parfois les téléopérateurs selon des grilles internes. Cette méthode peut être utile, mais elle reste souvent manuelle, lente et dépendante de l'appréciation humaine.

De plus, les téléopérateurs utilisent parfois des outils séparés pour régler le son, enregistrer leur voix ou communiquer avec les clients. Ces outils ne sont pas toujours liés à une plateforme de suivi. Par conséquent, il devient difficile de centraliser les résultats, de comparer les performances, de suivre l'évolution d'un téléopérateur ou de proposer un accompagnement personnalisé.

Un autre problème concerne l'assistance aux utilisateurs. Les clients ou les utilisateurs d'une plateforme peuvent avoir besoin de réponses rapides, mais les agents humains ne sont pas toujours disponibles. Les entreprises utilisent parfois des chatbots simples, mais ces derniers donnent souvent des réponses générales, sans prendre en compte une base de connaissances propre à l'organisation.

À cela s'ajoute une limite plus stratégique : le modèle économique classique des centres d'appels reste exclusivement adossé au résultat commercial immédiat de chaque appel (vente conclue, rendez-vous pris, incident traité). La matière vocale et textuelle produite en grande quantité au cours de l'activité quotidienne n'est généralement pas exploitée comme une ressource à part entière, alors même qu'elle représente un gisement précieux pour l'entraînement de modèles d'intelligence artificielle (reconnaissance vocale, modélisation du timbre, analyse des émotions, synthèse vocale, agents conversationnels). À notre connaissance, aucune solution courante ne propose à la fois d'améliorer la voix en temps réel pendant la conversation et de structurer, contrôler puis valoriser le contenu produit sous forme de jeux de données destinés à des centres de formation en IA.

Ainsi, l'étude de l'existant montre que les outils actuels sont généralement fragmentés. Certains se concentrent sur l'audio, d'autres sur la gestion des utilisateurs, d'autres sur le support client ou l'analyse, et aucun ne couvre la dimension de valorisation des données vocales. Il manque une solution qui réunit ces besoins dans un même projet, avec une partie web pour la gestion, le contrôle administratif et la constitution de jeux de données exploitables, et une partie desktop pour le travail vocal local et la production simultanée d'une matière audio purifiée, propre à l'entraînement de modèles vocaux.

## Exemples des solutions actuelles

Plusieurs solutions existantes peuvent répondre partiellement aux besoins liés à notre projet :

- **Audacity** : logiciel d'enregistrement et de traitement audio permettant de modifier une piste vocale, appliquer des effets et exporter des fichiers audio.
- **Krisp** : solution de suppression de bruit utilisée pendant les appels en ligne afin d'améliorer la clarté de la voix.
- **Voicemod** : application permettant de modifier la voix en temps réel et d'utiliser certains effets audio.
- **Zendesk** : plateforme de gestion de support client et de tickets utilisée par les entreprises pour organiser les demandes.
- **Intercom** : solution de messagerie client intégrant des fonctionnalités d'assistance et d'automatisation.
- **ChatGPT ou assistants conversationnels** : outils capables de générer des réponses intelligentes, mais qui nécessitent une intégration adaptée pour exploiter les données spécifiques d'une entreprise.

Ces solutions apportent chacune une réponse à un besoin particulier, mais elles ne couvrent pas l'ensemble du processus souhaité dans notre projet.

## Critique de l'existant

Les solutions actuelles présentent plusieurs limites lorsqu'elles sont utilisées dans un contexte professionnel de suivi vocal et de gestion des téléopérateurs.

Premièrement, les outils audio comme Audacity sont puissants pour l'édition, mais ils ne sont pas conçus pour un usage quotidien simple par un téléopérateur. Ils demandent souvent une certaine connaissance technique et ne proposent pas de suivi centralisé des résultats.

Deuxièmement, les solutions de réduction de bruit comme Krisp améliorent la qualité audio pendant les appels, mais elles ne fournissent pas une analyse complète de la performance vocale. Elles ne permettent pas, par exemple, de suivre l'évolution d'un utilisateur, de générer des exercices de coaching ou de relier les données à un tableau de bord manager.

Troisièmement, les plateformes de support comme Zendesk ou Intercom sont efficaces pour la gestion des tickets et la relation client, mais elles ne prennent pas en charge le traitement vocal local, l'analyse de la voix ou le coaching personnalisé du téléopérateur.

Enfin, les assistants intelligents peuvent aider à répondre aux utilisateurs, mais sans base de connaissances bien organisée et sans interface d'administration, ils risquent de fournir des réponses imprécises ou non adaptées au contexte réel de l'organisation.

Ces limites montrent la nécessité d'une solution plus complète, capable de regrouper dans un même projet la gestion web, l'intelligence artificielle, l'analyse vocale, le coaching et le traitement audio local.

## Solution proposée

La solution proposée consiste à développer une plateforme complète appelée **VoiceScore / AI Voice**, composée d'une application web et d'une application desktop. L'objectif est de créer un environnement cohérent qui accompagne les différents acteurs du système : administrateur, manager, téléopérateur et utilisateur final.

L'application web permet de centraliser la gestion. Elle offre aux administrateurs la possibilité de gérer les comptes, consulter les statistiques, suivre l'historique, superviser les tickets, administrer la base de connaissances et contrôler certains paramètres du système. Les managers peuvent suivre les performances des téléopérateurs, consulter les retours, gérer la disponibilité dans la marketplace et tester l'agent intelligent. Les utilisateurs peuvent accéder aux services proposés, échanger des messages et profiter d'un agent d'assistance.

L'application desktop complète cette plateforme en offrant un outil local de travail vocal. Elle permet au téléopérateur d'utiliser un mixeur audio, d'améliorer la qualité de sa voix, de réduire le bruit, d'enregistrer des essais et d'accéder aux fonctionnalités connectées comme l'analyse vocale, le coaching, le tableau de bord et l'historique. Le mode hors ligne permet d'utiliser les fonctions audio principales sans compte, tandis que le mode connecté donne accès aux services liés au backend.

La solution proposée répond ainsi aux problèmes observés dans l'existant :

- Centralisation des données et des utilisateurs.
- Suivi de la performance vocale.
- Traitement audio local adapté au travail quotidien.
- Coaching intelligent pour améliorer progressivement la voix.
- Gestion des tickets et des échanges.
- Agent intelligent basé sur une base de connaissances.
- Supervision web et utilisation desktop dans un même projet.

## Définition des branchements

Pour mieux organiser notre projet, nous distinguons trois types de branchements : le branchement de gestion, le branchement d'organisation et le branchement technique. Cette séparation permet de clarifier les responsabilités du système et de mieux comprendre son fonctionnement global.

## Branchement Gestion

Le branchement de gestion concerne les fonctionnalités liées au pilotage de la plateforme. Il comprend la gestion des comptes utilisateurs, des rôles, des téléopérateurs, des managers et des administrateurs. Il couvre également la gestion des tickets, des historiques d'analyse, des tableaux de bord et des données nécessaires au suivi de la performance.

Dans notre projet, ce branchement permet aux responsables de disposer d'une vision claire sur l'activité de la plateforme. Ils peuvent consulter les résultats, suivre l'évolution des téléopérateurs, organiser les demandes et prendre des décisions basées sur des données centralisées.

## Branchement d'Organisation

Le branchement d'organisation concerne la manière dont les différents acteurs interagissent dans le système. L'administrateur supervise la plateforme, le manager suit les équipes et la qualité du travail, le téléopérateur utilise l'application desktop et consulte ses résultats, tandis que l'utilisateur final accède aux services de support, de marketplace ou d'assistance.

Ce branchement définit aussi l'organisation des flux de travail : création des comptes, authentification, analyse vocale, consultation des tableaux de bord, traitement des tickets, gestion de la base de connaissances et communication entre les différents profils.

Grâce à cette organisation, chaque utilisateur dispose d'un espace adapté à son rôle, ce qui rend la plateforme plus claire, plus sécurisée et plus facile à utiliser.

## Branchement Technique

Le branchement technique regroupe les choix technologiques et les composants nécessaires au fonctionnement du projet. La plateforme web est développée avec React pour l'interface utilisateur. Le backend repose sur FastAPI, qui fournit les différentes API nécessaires à l'authentification, à la gestion des données, à l'analyse vocale, au RAG, aux tickets et à la supervision.

L'application desktop est développée avec React, Vite et Tauri. Elle utilise des technologies audio comme le Web Audio API côté interface et des composants natifs côté desktop pour la capture et le traitement local. Cette architecture permet de combiner la rapidité d'une interface web moderne avec les capacités locales d'une application installée sur ordinateur.

La communication entre les parties se fait à travers des API. Le backend joue le rôle de point central, tandis que l'application web et l'application desktop consomment les services selon leurs besoins.

## Méthodologie de Gestion de Projet

La gestion de projet représente un élément essentiel pour assurer la bonne réalisation de notre solution. Notre projet contient plusieurs modules et plusieurs types d'utilisateurs. Il nécessite donc une organisation claire, une planification progressive et une capacité d'adaptation face aux changements.

Pour cela, nous avons étudié les principales approches de gestion de projet afin de choisir la méthode la plus adaptée à notre contexte. Le projet étant composé d'une partie web, d'une partie desktop, d'un backend, de fonctionnalités audio et de services intelligents, il était important d'adopter une méthode permettant de développer progressivement les fonctionnalités tout en les testant régulièrement.

## Approches de Gestion de Projet : Agile vs Traditionnelle

L'approche traditionnelle repose sur une planification complète dès le début du projet. Les étapes sont généralement réalisées de manière séquentielle : analyse, conception, développement, test et livraison. Cette approche peut être efficace lorsque les besoins sont stables et bien définis dès le départ.

L'approche Agile, au contraire, favorise l'adaptation et l'amélioration continue. Le projet est découpé en cycles courts, permettant de développer une partie fonctionnelle, de la tester, puis de l'améliorer. Cette méthode est particulièrement utile lorsque le projet contient plusieurs modules, des interfaces différentes et des besoins qui peuvent évoluer pendant la réalisation.

Dans notre cas, l'approche Agile est plus adaptée, car la plateforme regroupe plusieurs fonctionnalités qui doivent être validées progressivement : authentification, gestion des rôles, analyse vocale, mixeur desktop, coaching, tickets, marketplace et agent intelligent.

## Choix de la Méthode

Après comparaison des approches possibles, nous avons choisi d'adopter la méthode **Scrum**. Ce choix est justifié par la nature évolutive de notre projet et par la nécessité de livrer progressivement des fonctionnalités exploitables.

Scrum nous permet de diviser le travail en sprints. Chaque sprint se concentre sur un ensemble limité de tâches : par exemple la mise en place du backend, la création des interfaces web, l'intégration de l'analyse vocale, le développement de l'application desktop ou encore la gestion des tickets et de la base de connaissances.

Cette méthode facilite également la correction des erreurs, l'amélioration des interfaces et l'ajustement des priorités selon l'avancement réel du projet.

## Tableau comparatif des trois méthodes

| Critère | Cycle en cascade | Cycle en V | Scrum |
| --- | --- | --- | --- |
| Principe | Développement linéaire étape par étape | Développement avec validation associée à chaque étape | Développement itératif par sprints |
| Flexibilité | Faible | Moyenne | Élevée |
| Gestion des changements | Difficile après le démarrage | Possible mais coûteuse | Naturellement intégrée |
| Tests | Souvent réalisés après le développement | Prévus dès les phases de conception | Réalisés régulièrement à chaque sprint |
| Communication | Limitée aux grandes phases du projet | Structurée mais moins fréquente | Continue et collaborative |
| Avantages | Simple à comprendre, bonne visibilité initiale | Bonne relation entre conception et validation | Adapté aux projets évolutifs, amélioration continue |
| Inconvénients | Peu adapté aux changements | Peut devenir lourd pour les petits projets | Demande une bonne organisation et un suivi régulier |
| Adaptation à notre projet | Limitée | Moyenne | Très adaptée |

D'après cette comparaison, Scrum représente le meilleur choix pour notre projet, car il permet de développer progressivement une solution complète tout en gardant une bonne maîtrise des priorités.

## La méthode Scrum

Scrum est une méthode Agile de gestion de projet qui repose sur le développement itératif et incrémental. Elle consiste à découper le projet en périodes courtes appelées sprints. À la fin de chaque sprint, une partie fonctionnelle du produit doit être disponible, testée et prête à être améliorée si nécessaire.

Dans notre projet, Scrum nous aide à organiser le travail autour de modules concrets. Chaque sprint peut être consacré à un objectif précis, comme l'authentification, la gestion des utilisateurs, le tableau de bord, l'analyse vocale, le mixeur desktop, la gestion des tickets ou l'intégration de l'agent intelligent.

## Définition de Scrum

Scrum est un cadre de travail collaboratif utilisé pour gérer des projets complexes. Il repose sur trois principes principaux : la transparence, l'inspection et l'adaptation.

La transparence signifie que l'état du projet, les tâches à faire et les difficultés rencontrées doivent être visibles pour l'équipe. L'inspection permet de vérifier régulièrement l'avancement et la qualité du travail réalisé. L'adaptation consiste à ajuster la planification ou la méthode de travail lorsque des problèmes ou de nouveaux besoins apparaissent.

Scrum définit également plusieurs rôles :

- **Product Owner** : il définit les besoins, fixe les priorités et s'assure que le produit apporte une réelle valeur.
- **Scrum Master** : il veille au respect de la méthode Scrum et aide l'équipe à surmonter les obstacles.
- **Équipe de développement** : elle réalise les fonctionnalités, teste les modules et livre les incréments du projet.

Dans notre cas, l'utilisation de Scrum permet d'avancer de manière progressive, de mieux contrôler la qualité du projet et de garder une cohérence entre la partie web, la partie desktop et le backend.

## Conclusion

Dans ce chapitre, nous avons présenté le cadre général de notre projet, qui consiste à réaliser une plateforme complète de gestion et d'amélioration de la performance vocale. Nous avons montré que le projet se compose d'une application web et d'une application desktop appartenant au même système. L'application web assure la gestion, le suivi et la supervision, tandis que l'application desktop permet le traitement vocal local et l'accompagnement direct du téléopérateur.

Nous avons également étudié l'existant, présenté ses limites et proposé une solution adaptée aux besoins identifiés. Enfin, nous avons défini les principaux branchements du projet et justifié le choix de la méthode Scrum comme approche de gestion. Le chapitre suivant sera consacré à l'analyse et à la spécification des besoins fonctionnels et non fonctionnels de notre solution.
