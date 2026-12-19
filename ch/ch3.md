# Chapitre 3

## SPRINT 1 : PRÉPARATION DE L'ENVIRONNEMENT VOCAL LOCAL

## 3.1 Introduction

Le premier sprint de notre projet se concentre sur la préparation de l'environnement vocal local du téléopérateur au sein de l'application desktop **Voice Mixer Professional**, développée avec Tauri (cœur Rust pour le traitement audio temps réel et interface React pour la présentation). Cette partie représente le cœur opérationnel utilisé directement par le téléopérateur pour préparer, contrôler et améliorer sa voix avant ou pendant son activité, indépendamment de toute connexion réseau.

L'objectif principal de ce sprint est de fournir un espace de mixage vocal local permettant d'utiliser le microphone, de configurer la chaîne de traitement audio (mixeur), de gérer une musique de fond et d'enregistrer la voix. Dans ce chapitre, nous détaillerons la planification, l'analyse des besoins, ainsi que la conception des diagrammes UML et des maquettes pour les interfaces de gestion du microphone, du mixeur, de la musique et de l'enregistrement.

## 3.2 Backlog du sprint 1

Le tableau ci-dessous décrit le backlog du sprint 1 :

**Tab. 3.0 : Backlog du sprint 1**

| ID | Thème | User Story | Priorité |
| --- | --- | --- | --- |
| 1 | Gestion du microphone | En tant que téléopérateur, je veux sélectionner et activer mon microphone afin de capturer ma voix dans l'application desktop. | Haute |
| 2 | Visualisation du niveau audio | En tant que téléopérateur, je veux voir le niveau de mon entrée micro afin de vérifier que ma voix est correctement captée. | Haute |
| 3 | Réduction de bruit | En tant que téléopérateur, je veux activer un filtre de suppression du bruit afin de réduire les sons faibles ou parasites. | Haute |
| 4 | Égaliseur audio | En tant que téléopérateur, je veux régler les graves, médiums et aigus afin d'adapter le rendu de ma voix. | Moyenne |
| 5 | Compresseur | En tant que téléopérateur, je veux stabiliser les variations de volume afin d'obtenir une voix plus régulière. | Moyenne |
| 6 | De-esser | En tant que téléopérateur, je veux réduire les sifflantes afin d'améliorer le confort d'écoute. | Moyenne |
| 7 | Lecteur de musique | En tant que téléopérateur, je veux charger et lire une musique de fond afin de préparer une ambiance audio. | Moyenne |
| 8 | Auto-ducking | En tant que téléopérateur, je veux baisser automatiquement la musique pendant l'enregistrement vocal afin de garder ma voix claire. | Moyenne |
| 9 | Enregistrement vocal | En tant que téléopérateur, je veux enregistrer ma voix localement afin de conserver un échantillon vocal. | Haute |
| 10 | Sauvegarde de l'enregistrement | En tant que téléopérateur, je veux sauvegarder mon enregistrement sur disque afin de le conserver pour exploitation ultérieure. | Moyenne |

## 3.3 Analyse

Cette partie du document présente une analyse approfondie des besoins liés à la préparation vocale locale du téléopérateur. Tout d'abord, nous présenterons un diagramme des cas d'utilisation pour mieux comprendre les différentes actions qu'un téléopérateur peut effectuer dans le module local. Ensuite, nous fournirons une description textuelle détaillée des cas d'utilisation associés. Pour illustrer ces interactions, nous inclurons par la suite des diagrammes de séquence dans la section de conception.

### 3.3.1 Diagramme des cas d'utilisation sprint 1

Le diagramme suivant représente les cas d'utilisation de la partie locale de l'application desktop. Il contient un seul acteur principal — le téléopérateur — et regroupe l'ensemble des fonctionnalités locales du module Voice Mixer en quatre cas d'utilisation.

```mermaid
flowchart LR
    Teleop(["Téléopérateur"])

    subgraph LocalApp["Application desktop - Partie locale"]
        UC1(("Gérer le microphone"))
        UC2(("Configurer le mixeur audio"))
        UC3(("Gérer la musique"))
        UC4(("Enregistrer la voix"))
    end

    Teleop --- UC1
    Teleop --- UC2
    Teleop --- UC3
    Teleop --- UC4
```

**Fig. 3.1 : Diagramme des cas d'utilisation sprint 1**

### 3.3.2 Description textuelle des cas d'utilisation

**Description textuelle du cas d'utilisation « Gérer le microphone »**

**Tab. 3.1 : Description textuelle du cas d'utilisation « Gérer le microphone »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Gérer le microphone |
| Acteur | Téléopérateur |
| Résumé | Le téléopérateur sélectionne un périphérique d'entrée et démarre ou arrête la capture audio. L'application affiche également le niveau du signal capté. |
| Pré-condition | L'application desktop est lancée et le système dispose d'au moins un microphone disponible. |
| Scénario nominal | 1. Le système énumère les périphériques audio disponibles.<br>2. Le téléopérateur sélectionne le microphone souhaité.<br>3. Le téléopérateur clique sur le bouton d'activation du micro.<br>4. Le moteur audio Rust ouvre le flux d'entrée et démarre la chaîne DSP.<br>5. Le VU meter affiche le niveau audio en temps réel.<br>6. Le téléopérateur peut arrêter le micro à tout moment. |
| Enchaînements alternatifs | Si l'accès au périphérique échoue, le système affiche un message d'erreur. Si aucun microphone n'est disponible, l'activation est désactivée. |
| Post conditions | Le microphone est actif et le flux audio est prêt à être consommé par le mixeur et l'enregistreur. |

**Description textuelle du cas d'utilisation « Configurer le mixeur audio »**

**Tab. 3.2 : Description textuelle du cas d'utilisation « Configurer le mixeur audio »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Configurer le mixeur audio |
| Acteur | Téléopérateur |
| Résumé | Le téléopérateur ajuste les paramètres de traitement audio (noise gate, égaliseur, compresseur, de-esser) afin d'améliorer le rendu de sa voix. |
| Pré-condition | L'application desktop est ouverte. Le moteur audio peut être actif ou inactif selon le réglage souhaité. |
| Scénario nominal | 1. Le système affiche les cartes de traitement audio.<br>2. Le téléopérateur active ou désactive la réduction de bruit et règle son seuil.<br>3. Le téléopérateur ajuste les gains de l'égaliseur 3 bandes (graves, médiums, aigus).<br>4. Le téléopérateur règle le compresseur (threshold, ratio, attack, release).<br>5. Le téléopérateur active ou désactive le de-esser et règle sa fréquence et son intensité.<br>6. À chaque modification, l'interface envoie la configuration unifiée au moteur Rust qui l'applique sur le DSP en temps réel. |
| Enchaînements alternatifs | Si un traitement est désactivé, ses paramètres ne sont pas appliqués mais restent mémorisés. Le téléopérateur peut sauvegarder ou charger un preset. |
| Post conditions | Les paramètres audio locaux sont configurés selon les préférences du téléopérateur et appliqués à la chaîne DSP. |

**Description textuelle du cas d'utilisation « Gérer la musique »**

**Tab. 3.3 : Description textuelle du cas d'utilisation « Gérer la musique »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Gérer la musique |
| Acteur | Téléopérateur |
| Résumé | Le téléopérateur charge un fichier audio comme musique de fond, contrôle sa lecture, règle son volume et active l'auto-ducking. |
| Pré-condition | L'application desktop est lancée et un fichier audio est disponible sur la machine locale. |
| Scénario nominal | 1. Le téléopérateur clique sur le bouton de chargement de fichier.<br>2. Le système ouvre la boîte de dialogue native (Tauri).<br>3. Le téléopérateur choisit un fichier audio.<br>4. Le moteur Rust charge et décode le fichier.<br>5. Le téléopérateur lance la lecture, met en pause ou arrête la musique.<br>6. Le téléopérateur ajuste le volume et active la boucle si nécessaire.<br>7. Le téléopérateur active l'auto-ducking et définit le pourcentage de réduction. |
| Enchaînements alternatifs | Si aucun fichier n'est choisi, le lecteur reste vide. Si le fichier n'est pas décodable, le système affiche un message d'erreur et ne lance pas la lecture. |
| Post conditions | La musique de fond est prête à être utilisée dans l'environnement local et son comportement vis-à-vis de l'enregistrement est défini. |

**Description textuelle du cas d'utilisation « Enregistrer la voix »**

**Tab. 3.4 : Description textuelle du cas d'utilisation « Enregistrer la voix »**

| Élément | Description |
| --- | --- |
| Nom du cas d'utilisation | Enregistrer la voix |
| Acteur | Téléopérateur |
| Résumé | Le téléopérateur lance un enregistrement vocal local à partir du microphone actif et de la chaîne DSP, puis sauvegarde le résultat sur disque. |
| Pré-condition | Le microphone est activé et la chaîne audio est en cours d'exécution. |
| Scénario nominal | 1. Le téléopérateur clique sur le bouton de démarrage d'enregistrement.<br>2. Le moteur Rust initialise l'enregistreur et démarre le chronomètre.<br>3. Si une musique est en cours de lecture et que l'auto-ducking est actif, le volume de la musique est réduit automatiquement.<br>4. Le téléopérateur parle dans le microphone, le DSP traite le signal et l'enregistreur stocke les échantillons traités.<br>5. Le téléopérateur arrête l'enregistrement.<br>6. Le moteur Rust finalise le buffer et restaure le volume de la musique.<br>7. Le téléopérateur écoute la prévisualisation puis sauvegarde le fichier sur disque. |
| Enchaînements alternatifs | Si le microphone n'est pas actif, le système demande d'abord de démarrer le micro. Si l'écriture du fichier échoue, un message d'erreur est affiché. |
| Post conditions | Un enregistrement vocal est disponible localement, écoutable et sauvegardable en WAV pour exploitation ultérieure. |

## 3.4 Conception

Dans cette section, nous présentons les différents diagrammes de séquence détaillés utilisés lors du premier sprint. Chaque cas d'utilisation est représenté par un diagramme qui décrit les interactions entre le téléopérateur, l'interface React et les composants Rust du moteur audio Tauri.

**Diagramme de séquence « Gérer le microphone »**

Ce diagramme de séquence décrit le processus de sélection et d'activation du microphone par le téléopérateur dans le système.

```mermaid
sequenceDiagram
    actor Teleop as Téléopérateur
    participant UI as MixerPage (React)
    participant Cmd as Tauri Commands
    participant Engine as AudioEngine (Rust)
    participant DSP as DspProcessor
    participant VU as VU Meter

    Teleop->>UI: Ouvrir la page Mixer
    UI->>Cmd: invoke("get_available_devices")
    Cmd->>Engine: enumerate_devices()
    Engine-->>Cmd: AvailableDevices
    Cmd-->>UI: Liste des microphones
    UI-->>Teleop: Afficher la liste des périphériques
    Teleop->>UI: Sélectionner un microphone
    UI->>Cmd: invoke("set_input_device", nom)
    Cmd->>Engine: set_input_device(nom)
    Teleop->>UI: Cliquer sur "Start Mic"
    UI->>Cmd: invoke("start_audio")
    Cmd->>Engine: start_audio()
    Engine->>DSP: Initialiser la chaîne DSP
    Engine-->>Cmd: Ok
    Cmd-->>UI: Audio démarré
    loop Boucle d'analyse
        Engine->>VU: Flux d'échantillons
        VU-->>Teleop: Afficher le niveau audio
    end
    Teleop->>UI: Cliquer sur "Stop Mic"
    UI->>Cmd: invoke("stop_audio")
    Cmd->>Engine: stop_audio()
    Engine-->>UI: Flux audio arrêté
```

**Fig. 3.2 : Diagramme de séquence « Gérer le microphone »**

**Diagramme de séquence « Configurer le mixeur audio »**

Ce diagramme de séquence décrit le processus de configuration des traitements audio (réduction de bruit, égaliseur, compresseur, de-esser) par le téléopérateur dans le système.

```mermaid
sequenceDiagram
    actor Teleop as Téléopérateur
    participant UI as MixerPage (React)
    participant Cmd as Tauri Commands
    participant Engine as AudioEngine (Rust)
    participant DSP as DspProcessor
    participant Noise as NoiseSuppressor

    Teleop->>UI: Activer la réduction de bruit
    UI->>UI: Mettre à jour UnifiedConfig.noise_gate.enabled
    UI->>Cmd: invoke("update_config", config)
    Cmd->>Engine: update_config(config)
    Engine->>Noise: Mettre à jour seuil et activation
    Teleop->>UI: Régler low / mid / high de l'égaliseur
    UI->>Cmd: invoke("update_config", config)
    Cmd->>DSP: Appliquer les gains EQ
    Teleop->>UI: Régler threshold / ratio / attack / release
    UI->>Cmd: invoke("update_config", config)
    Cmd->>DSP: Mettre à jour le compresseur
    Teleop->>UI: Activer le de-esser et régler fréquence / intensité
    UI->>Cmd: invoke("update_config", config)
    Cmd->>DSP: Mettre à jour le de-esser
    DSP-->>Engine: Chaîne DSP mise à jour
    Engine-->>UI: Ok
    UI-->>Teleop: Afficher les nouvelles valeurs appliquées
    opt Sauvegarde de preset
        Teleop->>UI: Cliquer sur "Save Preset"
        UI->>Cmd: invoke("save_preset", nom, config)
        Cmd-->>UI: Preset sauvegardé
    end
```

**Fig. 3.3 : Diagramme de séquence « Configurer le mixeur audio »**

**Diagramme de séquence « Gérer la musique »**

Ce diagramme de séquence décrit le processus de chargement et de lecture d'une musique de fond par le téléopérateur dans le système.

```mermaid
sequenceDiagram
    actor Teleop as Téléopérateur
    participant UI as MixerPage (React)
    participant Dialog as Boîte de dialogue Tauri
    participant Cmd as Tauri Commands
    participant Player as MusicPlayer (Rust)
    participant Engine as AudioEngine

    Teleop->>UI: Cliquer sur "Charger une musique"
    UI->>Dialog: open({filters audio})
    Dialog-->>UI: Chemin du fichier sélectionné
    UI->>Cmd: invoke("load_music", file_path)
    Cmd->>Player: load_file(path)
    Player-->>Cmd: Ok (fichier décodé)
    Cmd-->>UI: Musique chargée
    UI-->>Teleop: Afficher le nom du fichier
    Teleop->>UI: Cliquer sur "Play"
    UI->>Cmd: invoke("play_music")
    Cmd->>Player: play()
    Player->>Engine: Mixer la piste musique
    Teleop->>UI: Régler le volume
    UI->>Cmd: invoke("set_music_volume", volume)
    Cmd->>Player: set_volume(volume)
    Teleop->>UI: Activer la boucle
    UI->>Cmd: invoke("set_music_loop", true)
    Cmd->>Player: set_looping(true)
    Teleop->>UI: Activer l'auto-ducking et régler le taux
    UI->>UI: Mémoriser duckAmount dans UnifiedConfig
    Teleop->>UI: Cliquer sur "Pause" ou "Stop"
    UI->>Cmd: invoke("pause_music" | "stop_music")
    Cmd->>Player: pause() | stop()
    Player-->>UI: État mis à jour
```

**Fig. 3.4 : Diagramme de séquence « Gérer la musique »**

**Diagramme de séquence « Enregistrer la voix »**

Ce diagramme de séquence décrit le processus d'enregistrement vocal local par le téléopérateur dans le système.

```mermaid
sequenceDiagram
    actor Teleop as Téléopérateur
    participant UI as MixerPage (React)
    participant Cmd as Tauri Commands
    participant Recorder as VoiceRecorder (Rust)
    participant DSP as DspProcessor
    participant Player as MusicPlayer
    participant FS as Système de fichiers

    Teleop->>UI: Cliquer sur "Start Recording"
    UI->>Cmd: invoke("is_audio_running")
    Cmd-->>UI: true
    UI->>Cmd: invoke("start_voice_recording")
    Cmd->>Recorder: start()
    Recorder-->>Cmd: Ok
    opt Auto-ducking actif
        UI->>Cmd: invoke("set_music_volume", volume * (1 - duck))
        Cmd->>Player: set_volume(reduit)
    end
    UI-->>Teleop: Afficher le chronomètre
    loop Pendant l'enregistrement
        DSP->>Recorder: Pousser les échantillons traités
    end
    Teleop->>UI: Cliquer sur "Stop Recording"
    UI->>Cmd: invoke("stop_voice_recording")
    Cmd->>Recorder: stop()
    Recorder-->>Cmd: Buffer finalisé
    opt Auto-ducking actif
        UI->>Cmd: invoke("set_music_volume", volume_initial)
        Cmd->>Player: set_volume(initial)
    end
    UI->>Cmd: invoke("get_voice_recording_info")
    Cmd-->>UI: (samples, sample_rate, durée)
    UI-->>Teleop: Afficher la prévisualisation
    opt Écouter l'aperçu
        Teleop->>UI: Cliquer sur "Play"
        UI->>Cmd: invoke("play_voice_recording")
        Cmd->>Recorder: play_back()
    end
    opt Sauvegarder le fichier
        Teleop->>UI: Cliquer sur "Save"
        UI->>Cmd: invoke("save_voice_recording", file_path)
        Cmd->>Recorder: write_wav(path)
        Recorder->>FS: Écrire le fichier WAV
        FS-->>Recorder: Ok
        Recorder-->>UI: Fichier sauvegardé
    end
```

**Fig. 3.5 : Diagramme de séquence « Enregistrer la voix »**

## 3.5 Diagramme de classes sprint 1

Le diagramme de classes du sprint représente les principales classes logiques de la partie locale de l'application. Il modélise les composants manipulés dans le module Voice Mixer : interface React, ponts Tauri et moteur audio Rust (microphone, chaîne de traitement audio, musique de fond et enregistrement vocal).

```mermaid
classDiagram
    class MixerPage {
        bool micActive
        bool recording
        int recordingTime
        UnifiedConfig config
        startMic()
        stopMic()
        updateConfig()
        loadMusic()
        playMusic()
        pauseMusic()
        stopMusic()
        startRecording()
        stopRecording()
        saveRecording()
    }

    class AudioEngine {
        bool running
        InputDevice input
        OutputDevice output
        start_audio()
        stop_audio()
        set_input_device()
        set_output_device()
        update_config()
    }

    class DspProcessor {
        NoiseSuppressor noise
        Equalizer eq
        Compressor compressor
        DeEsser deEsser
        process(samples)
    }

    class NoiseSuppressor {
        bool enabled
        float threshold
        update()
    }

    class Equalizer {
        float low
        float mid
        float high
        update()
    }

    class Compressor {
        float threshold
        float ratio
        float attack
        float release
        update()
    }

    class DeEsser {
        bool enabled
        int frequency
        int amount
        update()
    }

    class MusicPlayer {
        string filePath
        bool playing
        float volume
        bool looping
        float duckAmount
        load_file()
        play()
        pause()
        stop()
        set_volume()
        set_looping()
    }

    class VoiceRecorder {
        Vec~f32~ buffer
        u32 sampleRate
        float duration
        start()
        stop()
        play_back()
        write_wav()
        clear()
    }

    class UnifiedConfig {
        NoiseGateConfig noiseGate
        EqualizerConfig eq
        CompressorConfig compressor
        DeEsserConfig deEsser
        MusicConfig music
    }

    MixerPage --> AudioEngine : invoke
    MixerPage --> MusicPlayer : invoke
    MixerPage --> VoiceRecorder : invoke
    MixerPage --> UnifiedConfig
    AudioEngine --> DspProcessor
    DspProcessor --> NoiseSuppressor
    DspProcessor --> Equalizer
    DspProcessor --> Compressor
    DspProcessor --> DeEsser
    DspProcessor --> VoiceRecorder : push samples
    AudioEngine --> MusicPlayer : mix
```

**Fig. 3.6 : Diagramme de classes sprint 1**

## 3.6 Réalisation

Cette section est consacrée à la présentation du travail effectué au moyen de captures d'écran issues de l'application desktop **Voice Mixer Professional**.

**Interface « Gestion du microphone »**

Cette interface permet au téléopérateur de visualiser la liste des périphériques d'entrée disponibles, de sélectionner son microphone et de démarrer la capture audio via la commande Tauri `start_audio`. Un VU meter affiche en temps réel le niveau du signal capté afin de vérifier que la voix est correctement prise en compte, et un bouton permet d'arrêter le flux à tout moment via `stop_audio`.

**Fig. 3.7 : Interface « Gestion du microphone »**

**Interface « Configuration du mixeur audio »**

Cette interface regroupe les cartes de traitement audio : réduction de bruit (noise gate avec seuil en décibels), égaliseur 3 bandes (graves, médiums, aigus), compresseur (threshold, ratio, attack, release) et de-esser (fréquence et intensité). À chaque modification d'un paramètre, l'interface React envoie une configuration unifiée au moteur Rust via la commande `update_config`, qui propage les changements au `DspProcessor` en temps réel. Le téléopérateur peut également sauvegarder ses réglages sous forme de preset et les recharger ultérieurement.

**Fig. 3.8 : Interface « Configuration du mixeur audio »**

**Interface « Gestion de la musique »**

Cette interface permet au téléopérateur de charger un fichier audio local via la boîte de dialogue native Tauri, puis de contrôler la lecture (play, pause, stop), le volume et le mode boucle. Elle expose également l'option d'auto-ducking, qui réduit automatiquement le volume de la musique pendant un enregistrement vocal et le restaure ensuite, afin que la voix reste prioritaire.

**Fig. 3.9 : Interface « Gestion de la musique »**

**Interface « Enregistrement de la voix »**

Cette interface permet au téléopérateur de lancer un enregistrement vocal à partir du microphone actif et de la chaîne DSP. Un chronomètre indique la durée d'enregistrement en cours. À l'arrêt, le téléopérateur peut écouter une prévisualisation locale, puis sauvegarder le résultat sur disque au format WAV via la commande `save_voice_recording`.

**Fig. 3.10 : Interface « Enregistrement de la voix »**

## 3.7 Conclusion

Ce chapitre a mis en lumière le premier sprint du projet, se concentrant sur la préparation de l'environnement vocal local du téléopérateur dans l'application desktop **Voice Mixer Professional**. À travers l'analyse des besoins, la conception des cas d'utilisation, des diagrammes de séquence et du diagramme de classes, ainsi que la présentation des interfaces utilisateur, nous avons jeté les bases solides pour le développement à venir.

Ce sprint fournit au téléopérateur un environnement local autonome — gestion du microphone, configuration du mixeur audio, lecture de musique de fond et enregistrement vocal — capable de préparer la voix avant toute intégration avec les fonctionnalités connectées (analyse cloud, historique, coaching et supervision) qui seront traitées dans les sprints suivants. Il marque ainsi le début concret de la réalisation du projet, et nous sommes impatients de poursuivre la mise en œuvre dans les chapitres à venir.
