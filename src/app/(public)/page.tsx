import Image from "next/image";
import { Button } from "@/components/ui/button";
import { ProjectShowcase } from "@/components/project-showcase";
import { ContactLink, ProjectContactLink } from "@/components/project-link";
import { ContactSection } from "@/components/contact-section";
import { StudioBall } from "@/components/studio-ball";

export default function HomePage() {
  return (
    <>
      <StudioBall />
      <section className="home-hero" aria-labelledby="home-title">
        <div className="site-container">
          <p className="home-studio-signature">Studio web indépendant · Bulle, Suisse romande</p>
          <div className="home-intro">
            <h1 id="home-title">Le web,<br />à votre <span className="hero-title-last">mesure<span className="studio-period" data-ball-anchor="hero" aria-hidden="true" /><span className="visually-hidden">.</span></span></h1>
            <div className="home-intro-copy">
              <p>Des sites et des applications sur mesure, pour votre activité.</p>
              <p>Nous concevons et développons votre projet. De la première idée à la mise en ligne, une seule personne de contact.</p>
              <div className="hero-actions">
                <Button size="lg" asChild><ContactLink section="hero">Parlons de votre projet</ContactLink></Button>
                <a href="#realisations" className="text-link">Découvrir les réalisations</a>
              </div>
            </div>
          </div>
          <div className="home-footnote"><span>Conception & développement</span><a href="#approche">Indépendance</a></div>
        </div>
      </section>

      <ProjectShowcase />

      <div className="site-container clients-container">
        <p className="section-kicker">Quelques collaborations</p>
        <div className="work-clients" aria-label="Quelques collaborations">
          {[
            ["/brands/pattus-wordmark-20261215.svg", "Pattùs Hotel"], ["/trust/logo-potentille.png", "Potentille"],
            ["/trust/lodges.png", "Lodges"], ["/trust/alpha.png", "Alpha Hotel"],
            ["/trust/dipiaza.png", "Dipiaza"], ["/trust/logo-campus.png", "Campus"],
            ["/trust/graphomouv.png", "Graphomouv", "https://graphomouv.ch/"],
          ].map(([src, name, href]) => href
            ? <a key={src} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${name} (nouvel onglet)`}><Image src={src} alt={name} width={112} height={64} /></a>
            : <Image key={src} src={src} alt={name} className={name === "Pattùs Hotel" ? "pattus-current-wordmark" : undefined} width={112} height={64} />)}
        </div>
      </div>

      <section id="approche" className="site-section studio-section" aria-labelledby="studio-title">
        <div className="site-container studio-grid">
          <figure className="studio-person">
            <div className="studio-portrait-window"><Image src="/guillaume-portrait.jpg" alt="Guillaume Perrottet" width={341} height={341} sizes="(max-width: 640px) 144px, 264px" draggable={false} /><span className="studio-nose" data-ball-anchor="studio" aria-hidden="true" /></div>
            <figcaption>Guillaume Perrottet</figcaption>
          </figure>
          <div className="studio-copy">
            <p className="section-kicker">Le studio</p>
            <h2 id="studio-title" className="section-heading">Un échange direct.</h2>
            <p>Webbing conçoit et développe des sites et des applications à Bulle, en Suisse romande. Chaque projet part de votre activité, de vos utilisateurs et de ce qui vous serait utile.</p>
            <p>Nous définissons le besoin et les prochaines étapes ensemble. Selon le projet, nous collaborons avec des designers et d’autres créateurs.</p>
            <ProjectContactLink section="studio" />
          </div>
        </div>
      </section>

      <section id="methode" className="site-section method-section" aria-labelledby="method-title">
        <div className="site-container">
          <div className="section-intro"><div><p className="section-kicker">Notre approche</p><h2 id="method-title" className="section-heading">Votre métier donne le <span className="method-last-word">ton<span className="method-period" data-ball-anchor="method" aria-hidden="true"><span className="method-static-dot" data-method-dot="" /></span><span className="visually-hidden">.</span></span></h2></div><p>Un projet à votre mesure,<br />des choix que l’on fait ensemble.</p></div>
          <dl className="studio-method">
            <div><dt>Comprendre</dt><dd>Votre activité, vos clients, vos habitudes. Nous définissons le besoin avant de choisir la solution.</dd></div>
            <div><dt>Concevoir & réaliser</dt><dd>Les contenus, les parcours, les fonctions : nous construisons votre site ou votre application autour de votre usage.</dd></div>
            <div><dt>Mettre en ligne</dt><dd>Nous préparons le lancement avec vous, pour que vous puissiez prendre en main votre site ou votre application.</dd></div>
          </dl>
        </div>
      </section>

      <ContactSection />
    </>
  );
}
