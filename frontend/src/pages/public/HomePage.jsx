import React, { useEffect, useState } from 'react';
import { Link, createSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { faqs } from '../../data/faqs';
import { billingApi, catalogApi } from '../../services/api';
import { Button } from '../../components/common/Button';
import { ArenaStudio, StudioIcon } from '../../components/ArenaStudio';
import { StudioHeroMotion } from '../../components/StudioHeroMotion';
import { ResearchComparison } from '../../components/Comparison';

function ArenaLink({ example, scenario }) {
  const target = `/app/arena/new?${createSearchParams({ q: example.question, context: scenario.context })}`
  return <Link to={target}>Try this question <StudioIcon name="arrow" size={15} /></Link>
}

export const HomePage = () => {
  const { authConfig, user } = useAuth();
  const preview = !authConfig.email_delivery || authConfig.email_delivery === 'paused';
  const [activeFaq, setActiveFaq] = useState(0);
  const [models, setModels] = useState([]);
  const [plans, setPlans] = useState([]);
  const [catalogError, setCatalogError] = useState('');

  useEffect(() => {
    Promise.all([catalogApi.models(), preview ? Promise.resolve([]) : billingApi.plans().catch(() => [])])
      .then(([modelCatalog, planCatalog]) => {
        setModels(modelCatalog);
        setPlans(planCatalog.map((plan) => ({
          ...plan,
          tagline: plan.description,
          price: { monthly: plan.pricing.monthlyCents / 100 },
          period: '/ month',
          popular: plan.id === 'pro',
          features: plan.features.slice(0, 4).map((text) => ({ text, included: true })),
          cta: plan.id === 'free' ? 'Start Free' : `Choose ${plan.name}`,
          ctaLink: plan.id === 'free' ? '/auth/signup' : `/checkout?plan=${plan.id}&interval=monthly`,
        })));
      })
      .catch((error) => setCatalogError(error.message));
  }, [preview]);

  const benefits = [
    {
      num: '01',
      title: 'Multiple Perspectives',
      desc: 'Compare what each model recommends and see where their reasoning diverges.',
      icon: '✦'
    },
    {
      num: '02',
      title: 'Structured Cross-Examination',
      desc: 'Model critiques can surface assumptions and missing context before you act.',
      icon: '⚔'
    },
    {
      num: '03',
      title: 'One Consolidated Answer',
      desc: 'Read a single synthesis that brings the strongest points and trade-offs together.',
      icon: '⚡'
    }
  ];

  const steps = [
    {
      step: '01',
      title: 'Choose two models',
      desc: 'Pick two available models and give each a perspective to argue from.'
    },
    {
      step: '02',
      title: 'State the Dilemma',
      desc: 'Submit a hard technical trade-off, architectural question, strategic decision, or research query.'
    },
    {
      step: '03',
      title: 'Witness the Debate',
      desc: 'Models debate across rounds: presenting thesis claims, raising counterarguments, and revising their positions.'
    },
    {
      step: '04',
      title: 'Receive Synthesis',
      desc: 'Review the written synthesis and trade-offs, then copy the result into your workflow.'
    }
  ];

  return (
    <div className="home-page-view">
      <section className="studio-hero studio-hero-cinematic sg-landing" id="top">
        <StudioHeroMotion />
        <div className="studio-hero-inner">
          <div className="studio-hero-copy">
            <p className="studio-kicker"><span /> {authConfig.free_battles ? 'Free AI battles' : preview ? 'Public preview' : 'The multi-model workspace'}</p>
            <h1>Good answers<br />welcome <em>pushback.</em></h1>
            <p className="studio-hero-sub">Two AI models debate your question over four rounds. See where they disagree and get one recommendation.</p>
            <div className="studio-actions sg-launch">
              {authConfig.free_battles ? <Link to="/app/arena/new" className="studio-primary">Start a free battle <StudioIcon name="arrow" /></Link> :
              preview ? <a href="#examples" className="studio-primary">Try an example <StudioIcon name="arrow" /></a> :
                <Link to="/app/arena/new" className="studio-primary">Start a debate <StudioIcon name="arrow" /></Link>}
              {authConfig.free_battles ? <a href="#examples" className="sg-watch">See an example <StudioIcon name="chevron" size={16}/></a> : preview && authConfig.google_enabled
                ? <Link to={user ? '/account' : '/auth/signup'} className="studio-secondary">{user ? 'My account' : 'Sign up with Google'}</Link>
                : <a href="#how-it-works" className="studio-secondary">How it works <StudioIcon name="chevron" size={16} /></a>}
            </div>
            {(preview || authConfig.free_battles) && <p className="sg-launch-note">{authConfig.free_battles ? 'Free beta · 1 battle per account, 4 sitewide every 24 hours.' : authConfig.google_enabled ? 'Explore the examples for free. Live battles are paused.' : 'Sign-up, sign-in and live battles are paused during this preview.'}</p>}
          </div>
        </div>
      </section>

      <section className="sg-lab" aria-labelledby="sg-lab-title">
        <div className="sg-lab-copy">
          <span className="sg-eyebrow">Interactive example</span>
          <h2 id="sg-lab-title">What changes the answer?</h2>
          <p>Pick a question, then change one assumption. Watch how the same two arguments lead to a different recommendation.</p>
          <p className="sg-lab-note">Try it without an account or a free battle.</p>
        </div>
        <ArenaStudio Action={preview ? undefined : ArenaLink} />
      </section>

      <div className="sg-home-chart"><ResearchComparison /></div>
      {/* SECTION 3: Product Benefits */}
      <section className="section-benefits">
        <div className="section-container">
          <div className="section-header text-center">
            <span className="section-tag">WHY SANGRAM AI</span>
            <h2 className="section-title">See how the answer changes</h2>
            <p className="section-desc">
              Trace each recommendation back to the arguments behind it.
            </p>
          </div>

          <div className="benefits-grid">
            {benefits.map((b) => (
              <div key={b.num} className="benefit-card">
                <div className="benefit-top">
                  <span className="benefit-num">{b.num}</span>
                  <span className="benefit-icon">{b.icon}</span>
                </div>
                <h3 className="benefit-title">{b.title}</h3>
                <p className="benefit-desc">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4: How it works */}
      <section className="section-how-it-works" id="how-it-works">
        <div className="section-container">
          <div className="section-header text-center">
            <span className="section-tag">WORKFLOW</span>
            <h2 className="section-title">From question to synthesis</h2>
            <p className="section-desc">Follow the argument and review the trade-offs before you decide.</p>
          </div>

          <div className="steps-connected-grid">
            {steps.map((st) => (
              <div key={st.step} className="step-card">
                <div className="step-num-badge">{st.step}</div>
                <h3 className="step-title">{st.title}</h3>
                <p className="step-desc">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: Supported Models */}
      <section className="section-models-showcase">
        <div className="section-container">
          <div className="section-header text-center">
            <span className="section-tag">MODEL CATALOG</span>
            <h2 className="section-title">Choose the models for your question</h2>
            <p className="section-desc">
              Choose two available models. The first speaker also writes the final answer.
            </p>
          </div>

          {catalogError && <p className="auth-alert error-alert" role="alert">{catalogError}</p>}
          <div className="models-showcase-grid">
            {models.map((m) => (
              <div key={m.id} className="showcase-model-card">
                <div className="model-card-top">
                  <span className="m-accent-dot" style={{ backgroundColor: m.accent?.color || '#5B9DFF' }}></span>
                  <span className="m-name">{m.name}</span>
                  <span className="m-badge">{m.provider}</span>
                </div>
                <div className="m-version">{m.modelLabel}</div>
                <p className="m-desc">{m.desc}</p>
                <div className="m-footer">
                  <span className="m-status-text">{m.is_available ? 'Available' : 'Unavailable'}</span>
                  <Link to={m.is_available ? ("/app/arena/new?m1=" + m.id) : "/models"} className="m-select-btn">{m.is_available ? "Configure" : "Details"}</Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: Transparent Pricing Preview */}
      {!preview && <section className="section-pricing-preview">
        <div className="section-container">
          <div className="section-header text-center">
            <span className="section-tag">TRANSPARENT PLANS</span>
            <h2 className="section-title">Built for Engineers, Researchers, and Teams</h2>
            <p className="section-desc">Compare the current plan catalog. Paid subscriptions are not available yet.</p>
          </div>

          {catalogError && <p className="auth-alert error-alert" role="alert">{catalogError}</p>}
          <div className="pricing-cards-grid">
            {plans.slice(0, 3).map((plan) => (
              <div key={plan.id} className={`pricing-card ${plan.popular ? 'card-featured' : ''}`}>
                {plan.badge && <span className="plan-badge">{plan.badge}</span>}
                <h3 className="plan-name">{plan.name}</h3>
                <p className="plan-tagline">{plan.tagline}</p>
                <div className="plan-price-row">
                  <span className="price-num">${plan.price.monthly}</span>
                  <span className="price-period">{plan.period}</span>
                </div>
                <ul className="plan-feature-list">
                  {plan.features.slice(0, 4).map((f, i) => (
                    <li key={i} className={f.included ? 'feat-yes' : 'feat-no'}>
                      <span>{f.included ? '✓' : '—'}</span>
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>
                {plan.id === 'free' ? <Link to={plan.ctaLink} className="plan-cta-wrapper"><Button variant="outline" className="w-full">{plan.cta}</Button></Link> : <Button variant="outline" className="w-full" disabled>Payments unavailable</Button>}
              </div>
            ))}
          </div>

          <div className="text-center mt-6">
            <Link to="/pricing" className="view-full-pricing-link">
              View full plan matrix & feature comparison →
            </Link>
          </div>
        </div>
      </section>}

      {/* SECTION 7: FAQ */}
      <section className="section-faq">
        <div className="section-container">
          <div className="section-header text-center">
            <span className="section-tag">FREQUENTLY ASKED QUESTIONS</span>
            <h2 className="section-title">Answers to Common Inquiries</h2>
            <p className="section-desc">Everything you need to know about dialectic battles.</p>
          </div>

          <div className="faq-accordion-list">
            {faqs.slice(0, 5).map((faq, index) => {
              const isOpen = activeFaq === index;
              return (
                <div key={index} className={`faq-item ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="faq-question-btn"
                    onClick={() => setActiveFaq(isOpen ? -1 : index)}
                    aria-expanded={isOpen}
                  >
                    <span className="faq-q-text">{faq.q}</span>
                    <span className="faq-chevron">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && (
                    <div className="faq-answer-body">
                      <p>{faq.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 8: Final CTA */}
      {!preview && <section className="section-final-cta">
        <div className="section-container">
          <div className="final-cta-card">
            <h2 className="cta-headline">Ready to Enter the Arena?</h2>
            <p className="cta-desc">
              Bring different perspectives together and reach a stronger conclusion. Launch your first dialectic session in seconds.
            </p>
            <div className="cta-btn-group">
              <Link to="/app/arena">
                <Button variant="primary" size="lg" icon="⚔">
                  Enter the Arena Now
                </Button>
              </Link>
              <Link to="/auth/signup">
                <Button variant="outline" size="lg">
                  Create Free Account
                </Button>
              </Link>
            </div>
            <span className="cta-sub-note">No credit card required · Free tier available</span>
          </div>
        </div>
      </section>}
    </div>
  );
};

