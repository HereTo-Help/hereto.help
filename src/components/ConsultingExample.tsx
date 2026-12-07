import { getSiteContent } from '../services/content';
import { LinkButton } from './LinkButton';

export function ConsultingExample({ preview = false }: { preview?: boolean }) {
  const copy = getSiteContent().consultingExample;

  return (
    <section className="container section consulting-example">
      <div className="consulting-example-intro">
        <span className="eyebrow">{copy.eyebrow}</span>
        <h2>{copy.title}</h2>
        <p>{copy.intro}</p>
      </div>
      {preview ? (
        <LinkButton href="#/leistungen">{copy.action}</LinkButton>
      ) : (
        <>
          <article className="consulting-example-scenario">
            <h3>{copy.label}</h3>
            <p>{copy.scenario}</p>
            <p>{copy.cause}</p>
          </article>
          <div className="consulting-example-approach">
            <p>{copy.acceptance}</p>
            <h3>{copy.approachTitle}</h3>
            <p>{copy.approach}</p>
            <p>{copy.result}</p>
          </div>
        </>
      )}
    </section>
  );
}
