import { business } from '../lib/business'

export function WhatsAppBanner() {
  return (
    <section className="cta-band" aria-labelledby="cta-title">
      <div className="cta-band__inner">
        <div>
          <h2 id="cta-title" className="cta-band__title">
            ¿No encuentras una pieza?
          </h2>
          <p className="cta-band__text">
            Escríbenos por WhatsApp y te ayudamos a encontrarla.
          </p>
        </div>
        <a
          href={business.whatsappHref}
          className="cta cta--white"
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp {business.whatsapp}
        </a>
      </div>
    </section>
  )
}
