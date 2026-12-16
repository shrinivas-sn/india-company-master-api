import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { decodeId } from '../content/cin';

export default function CinDecoderPage() {
  const [id, setId] = useState('U27900GJ2025PTC166696');
  const decoded = decodeId(id);

  return (
    <div className="page-stack">
      <section className="card">
        <h1>CIN and LLPIN Decoder</h1>
        <p className="hero-lead">
          Paste a 21-character Corporate Identification Number (CIN) or an LLPIN such as ACQ-3882 to see what its format says.
          This reads the number only, in your browser; it does not prove the company exists.
        </p>

        <form className="lookup-form" onSubmit={(e) => e.preventDefault()}>
          <div className="field-group">
            <label htmlFor="decode-input">CIN or LLPIN</label>
            <input id="decode-input" value={id} onChange={(e) => setId(e.target.value)} />
          </div>
        </form>

        {decoded ? (
          <dl aria-live="polite">
            <dt>Type</dt>
            <dd>{decoded.type}</dd>
            {decoded.parts.map(([label, value]) => (
              <React.Fragment key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </React.Fragment>
            ))}
          </dl>
        ) : (
          <p aria-live="polite">Not a valid CIN or LLPIN format.</p>
        )}

        <p>
          To fetch the registry record, use the <Link to="/playground">playground</Link> or <code>GET /v1/company/{'{id}'}</code>.
        </p>
      </section>
    </div>
  );
}
