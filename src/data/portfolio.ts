export const applications = [
  {
    id: "openwind", name: "Openwind", url: "https://www.openwind.ch/", category: "Vent et sports de plein air",
    benefit: "Le vent, plus clair.",
    description: "Balises en direct, prévisions et webcams : Openwind réunit les repères utiles pour lire le vent. Ses articles et guides aident à comprendre les conditions et à connaître les spots. Un projet open source, construit avec sa communauté.",
    // Positioning: https://www.openwind.ch/fr, /fr/carnet and Morlon, read 2026-11-03.
    image: "/projects/openwind/observations-desktop.jpg", width: 937, height: 811,
  },
  {
    id: "wisp", name: "Wisp", url: "https://wisp.ch/", category: "Fichiers et travail collaboratif",
    benefit: "Organiser ses fichiers et travailler ensemble.",
    description: "Wisp réunit une bibliothèque privée pour classer ses fichiers, des espaces collaboratifs avec des droits d’accès et l’édition de documents Office en ligne avec les offres Pro et Team. Les fichiers sont stockés en Suisse. Le transfert par lien reste disponible pour les envois ponctuels.",
    // Positioning: https://wisp.ch/, /pricing and /download, read 2026-11-30.
    image: "/projects/wisp/transfer-selected-desktop.jpg", width: 432, height: 330,
  },
  {
    id: "mypapers", name: "Mypapers", url: "https://www.mypapers.ch/", category: "Notes, projets et établissements",
    benefit: "Écrivez librement. Gardez le fil.",
    description: "Vos notes, projets, tâches et documents dans un même espace. Retrouvez le suivi des équipements sur un plan, planifiez les interventions et préparez vos publications dans l’agenda. Sur le web et sur iPhone, votre équipe garde le fil avec le même compte.",
    // Positioning: https://www.mypapers.ch/#parcours and App Store id6836844314, read 2026-11-25.
    image: "/projects/mypapers/plan-real-anonymized.jpg", width: 1463, height: 1075,
  },
] as const;

// Attribute development explicitly while preserving collaborators’ conception credits.
export const projectContributions = {
  selfcamp: "Développement de l’application web de recherche et de réservation.",
  openwind: "Développement de l’application web et de l’app iPhone et iPad.",
  wisp: "Développement de l’application de partage et de gestion de fichiers.",
  mypapers: "Développement de l’application web et de l’app iPhone.",
  "pattus-hotel": "Développement du site multilingue. Conception : Pierre & Théo.",
  "alpha-hotel": "Développement du site web.",
  coachingbymarie: "Développement du site web.",
  graphomouv: "Développement du site pédagogique interactif.",
  dipiaza: "Développement du site web.",
} as const;

export const websites = [
  {
    id: "alpha-hotel", name: "Alpha Hotel", url: "https://www.alpha-hotel.ch/", category: "Hôtellerie", year: "2026",
    benefit: "Séjourner et travailler au cœur de Fribourg.",
    description: "Au cœur de Fribourg, Alpha Hotel réunit chambres, studios pour les longs séjours, coworking et espaces de réunion. Son site présente cette offre urbaine et accompagne aussi bien les séjours de passage que les besoins professionnels.",
    // Positioning: https://www.alpha-hotel.ch/en, read 2026-11-02.
    image: "/projects/alpha_project.png",
  },
  {
    id: "coachingbymarie", name: "Coachingbymarie", url: "https://www.coachingbymarie.ch/", category: "Coaching sportif", year: "2026",
    benefit: "Bouger avec un accompagnement adapté à ses objectifs.",
    description: "Coaching by Marie propose des cours collectifs en intérieur et en plein air, du coaching privé et des séances en entreprise autour de Bulle. Le site permet de découvrir les entraînements, de consulter le planning et de contacter la coach.",
    // Positioning: https://www.coachingbymarie.ch/, services read 2026-11-02.
    image: "/projects/coaching_projet.png",
  },
  {
    id: "graphomouv", name: "Graphomouv", url: "https://graphomouv.app/", category: "Apprentissage de l’écriture", year: "2026",
    benefit: "Voir le geste pour apprendre le tracé.",
    description: "Des animations montrent le tracé des lettres et des chiffres dans un site pédagogique interactif. Les exercices se parcourent aussi sur tablette, avec une navigation tactile.",
    // Public site checked 2026-11-02: /acces is password protected.
    // Retain only the previously supplied facts and original video; no inferred offer.
    image: "/projects/graphomouv-a.jpg",
  },
  {
    id: "dipiaza", name: "Dipiaza", url: "https://www.dipiaza.ch/", category: "Cafés et sandwicheries", year: "2024",
    benefit: "Trouver son café et sa pause gourmande.",
    description: "Dipiaza réunit des cafés et sandwicheries en Suisse romande, avec une histoire commencée en gare de Bulle. Le site présente l’enseigne, sa carte et ses différentes adresses pour retrouver les informations pratiques de chaque établissement.",
    // Positioning: https://www.dipiaza.ch/, history and locations read 2026-11-02.
    image: "/projects/static/dipiaza-home-current-desktop.jpg",
  },
] as const;

export const showcaseProjects = [
  {
    id: "selfcamp", name: "Selfcamp", url: "https://www.selfcamp.ch/", category: "Aires de camping-car", application: true, year: "2025",
    benefit: "Créer des aires de camping-car autonomes.",
    description: "Selfcamp accompagne les communes et les régions dans la création d’aires de camping-car, de leur aménagement à leur promotion. Une solution pour organiser l’accueil des vanlifers, gérer l’enregistrement et les taxes de séjour, et valoriser les commerces locaux.",
    features: ["Aires autonomes", "Enregistrement QR", "Taxes de séjour"],
    // Positioning: https://www.selfcamp.ch/about, read on 2026-11-02.
    screens: [
      { label: "Accueil", src: "/selfcamp_accueil.png", alt: "Selfcamp, recherche d’une aire de camping-car", width: 3004, height: 1922 },
      { label: "Parcours client", src: "/projects/selfcamp-client-journey-v11-poster.jpg", videoSrc: "/projects/selfcamp-client-journey-v11.mp4", mobileVideoSrc: "/projects/selfcamp-client-journey-mobile-v11.mp4", mobilePosterSrc: "/projects/selfcamp-client-journey-mobile-v11-poster.jpg", bookingStartAt: 6, bookingPosterSrc: "/projects/selfcamp-booking-dates-poster.jpg", mobileBookingPosterSrc: "/projects/selfcamp-booking-dates-mobile-poster.jpg", autoPlay: true, alt: "Le parcours de réservation Selfcamp : QR code, formulaire, paiement, accès et carte d’hôte. Données de démonstration.", width: 1920, height: 1080 },
    ],
  },
  ...applications.map((app) => ({
    ...app,
    application: true,
    features: app.id === "openwind" ? ["Balises et prévisions", "Articles et guides", "App iPhone et iPad", "Open source"] : app.id === "wisp" ? ["Bibliothèque privée", "Espaces collaboratifs", "Édition Office en ligne"] : ["Notes et projets", "Tâches et plans", "Agenda et communication", "App iPhone"],
    screens: app.id === "openwind" ? [
      { label: "Découvrir", src: "/projects/openwind/observations-desktop.jpg", alt: "Openwind : balises de vent, prévisions, articles et projet open source", width: 937, height: 811 },
      { label: "Prévisions", src: "/projects/openwind/forecast-desktop.jpg", alt: "Prévisions de modèle Open-Meteo à Morlon, capturées le 3 novembre 2026", width: 937, height: 549 },
    ] : [{ label: app.id === "wisp" ? "Parcours de partage" : "Découvrir Mypapers", src: app.image, alt: app.id === "wisp" ? "Wisp : trois fichiers d’exemple prêts à être partagés par lien" : "Mypapers : plan du Camping du Lac et suivi d’un équipement, avec un code fictif", width: app.width, height: app.height }],
  })),
  {
    id: "pattus-hotel", name: "Pattùs Hotel", url: "https://www.pattushotel.ch/fr", category: "Hôtel & restaurant", application: false, year: "2026",
    benefit: "Séjourner, travailler et se retrouver au bord du lac.",
    description: "À Saint-Aubin-Sauges, Pattùs réunit hôtel, restaurant, bar, séminaires et activités au bord du lac de Neuchâtel. Son nouveau site en français, anglais, allemand et italien présente les chambres, le bien-être et les sorties dans la région, avec un accès à la réservation de séjour.",
    features: ["Hôtel et restaurant", "Séminaires et événements", "Réservation en ligne"],
    // Redesigned /fr homepage, navigation and four language links checked 2026-12-15.
    screens: [{ label: "Site de Pattùs Hotel", src: "/projects/pattus-home-20261215-desktop.jpg", alt: "Le nouveau site de Pattùs Hotel, avec la réception et son comptoir en bois", width: 1425, height: 891 }],
  },
  ...websites.map((project) => ({
    ...project,
    application: false,
    features: project.id === "alpha-hotel" ? ["Séjours et studios", "Coworking et réunions", "Réservation en ligne"] : project.id === "coachingbymarie" ? ["Cours collectifs", "Coaching personnalisé", "Sport en entreprise"] : project.id === "graphomouv" ? ["Animation vidéo", "Tracé guidé", "Site interactif"] : ["Cafés et sandwicheries", "Carte et produits", "Adresses et horaires"],
    screens: project.id === "graphomouv" ? [{ label: "Animation du A majuscule", src: project.image, videoSrc: "/projects/graphomouv-a.mp4", alt: "Une animation Graphomouv montre le tracé du A majuscule sur un arbre", width: 1360, height: 1920 }] : [{ label: `Site de ${project.name}`, src: project.image, alt: `Le site de ${project.name}`, width: 1400, height: 900 }],
  })),
] as const;
