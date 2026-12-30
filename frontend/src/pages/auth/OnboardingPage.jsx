import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Logo } from '../../components/common/Logo';
import { catalogApi, userApi } from '../../services/api';

const starterQuestion = 'Should a small team build its first product as a modular monolith or use microservices?';
const steps = ['Choose Models', 'Ask a Question', 'Compare Answers'];

export const OnboardingPage = () => {
  const [step, setStep] = useState(1);
  const [models, setModels] = useState([]);
  const [archetype, setArchetype] = useState('');
  const [selectedModels, setSelectedModels] = useState([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const headingRef = useRef(null);
  const initialStep = useRef(true);
  const { user, setUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    Promise.all([catalogApi.models(), catalogApi.archetypes()]).then(([modelList, archetypes]) => {
      if (!active) return;
      const betaModels = modelList.filter((model) => model.provider === 'OpenRouter' && ['ember', 'nemotron'].includes(model.id));
      setModels(betaModels);
      setSelectedModels([]);
      setArchetype(archetypes[0]?.id || '');
    }).catch((error) => { if (active) setLoadError(error.message || 'Could not load available models.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (initialStep.current) { initialStep.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const availableCount = models.filter((model) => model.is_available).length;
  const questionLength = [...question.trim()].length;
  const questionValid = questionLength >= 10 && questionLength <= 1000;
  const matchup = selectedModels.map((id) => models.find((model) => model.id === id)).filter(Boolean);

  function selectModel(id) {
    setSelectedModels((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 2 ? [...current, id] : [current[1], id]);
  }

  async function finish() {
    if (saving || selectedModels.length !== 2 || !questionValid) return;
    setSaving(true);
    try {
      const updated = await userApi.completeOnboarding({ occupation: user?.occupation || null, models: selectedModels, archetype });
      setUser(updated);
      showToast('Your first debate is ready to review.', 'success');
      navigate(`/app/arena/new?q=${encodeURIComponent(question.trim())}&m1=${encodeURIComponent(selectedModels[0])}`);
    } catch (error) {
      showToast(error.message || 'Could not finish onboarding. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return <div className="onboarding-card onboarding-simple animate-scale-in">
    <div className="flex justify-center mb-6"><Logo size="md" showWordmark href="/home" /></div>
    <ol className="onboarding-step-list" aria-label={`Onboarding step ${step} of 3`}>
      {steps.map((label, index) => <li key={label} className={step === index + 1 ? 'current' : step > index + 1 ? 'complete' : ''} aria-current={step === index + 1 ? 'step' : undefined}>
        <span>{step > index + 1 ? '✓' : index + 1}</span><small>{label}</small>
      </li>)}
    </ol>

    {step === 1 && <section className="onboarding-step-content" aria-labelledby="onboarding-title">
      <h1 ref={headingRef} tabIndex={-1} id="onboarding-title" className="onboarding-title">Choose Models</h1>
      <p className="onboarding-sub">Choose two available models for your first debate. Model A opens; Model B challenges. You can change them in the Arena.</p>
      {loading ? <p className="onboarding-status" role="status">Loading available models…</p> : loadError ? <p className="auth-alert error-alert" role="alert">{loadError}</p> : availableCount < 2 ? <p className="auth-alert error-alert" role="alert">Two available models are needed to start a debate.</p> : null}
      <div className="models-onboarding-grid">
        {models.map((model) => {
          const position = selectedModels.indexOf(model.id);
          return <button key={model.id} type="button" disabled={!model.is_available} aria-pressed={position >= 0}
            className={`model-pick-card ${position >= 0 ? 'picked' : ''} ${!model.is_available ? 'unavailable' : ''}`} onClick={() => selectModel(model.id)}>
            <span className="model-pick-top"><span className="model-pick-dot" style={{ backgroundColor: model.accent?.color || '#00dcca' }} />
              <strong className="model-pick-name">{model.name}</strong><span className="pick-checkbox">{position >= 0 ? `Model ${position === 0 ? 'A' : 'B'}` : model.is_available ? 'Choose' : 'Unavailable'}</span></span>
            <span className="model-pick-provider">{model.provider} · {model.modelLabel}</span>
            <span className="model-pick-desc">{model.desc}</span>
          </button>;
        })}
      </div>
      <div className="onboarding-actions"><span className="onboarding-action-hint">{selectedModels.length}/2 models selected</span>
        <Button variant="primary" disabled={selectedModels.length !== 2 || loading || !!loadError} onClick={() => setStep(2)}>Next: Ask a Question →</Button></div>
    </section>}

    {step === 2 && <section className="onboarding-step-content" aria-labelledby="onboarding-title">
      <h1 ref={headingRef} tabIndex={-1} id="onboarding-title" className="onboarding-title">Ask a Question</h1>
      <p className="onboarding-sub">Use a decision, trade-off, or open question both models can reason through. You can edit it again before starting.</p>
      <label className="onboarding-question-label" htmlFor="onboarding-question">Your question</label>
      <textarea id="onboarding-question" className="onboarding-question" rows={4} maxLength={1000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="What decision are you weighing?" aria-describedby="onboarding-question-help" />
      <p id="onboarding-question-help" className="onboarding-question-help">{questionLength}/1,000 characters · Minimum 10</p>
      <button className="onboarding-example" type="button" onClick={() => setQuestion(starterQuestion)}>Use an example question <span aria-hidden="true">→</span></button>
      <div className="onboarding-actions"><Button variant="outline" onClick={() => setStep(1)}>← Back</Button>
        <Button variant="primary" disabled={!questionValid} onClick={() => setStep(3)}>Next: Compare Answers →</Button></div>
    </section>}

    {step === 3 && <section className="onboarding-step-content" aria-labelledby="onboarding-title">
      <h1 ref={headingRef} tabIndex={-1} id="onboarding-title" className="onboarding-title">Compare Answers</h1>
      <p className="onboarding-sub">Your setup is ready. In the Arena, review both arguments and the final synthesis before deciding what to use.</p>
      <div className="onboarding-compare">
        <div className="onboarding-compare-question"><small>YOUR QUESTION</small><strong>{question.trim()}</strong></div>
        <div className="onboarding-compare-models">
          <div><small>MODEL A · OPENS</small><strong>{matchup[0]?.name}</strong><span>First answer and reasoning</span></div>
          <b aria-hidden="true">VS</b>
          <div><small>MODEL B · CHALLENGES</small><strong>{matchup[1]?.name}</strong><span>Counterpoint and critique</span></div>
        </div>
        <div className="onboarding-compare-outcome"><strong>Then: one synthesis</strong><span>See where the models agree, disagree, and what remains uncertain.</span></div>
      </div>
      <div className="onboarding-actions"><Button variant="outline" onClick={() => setStep(2)}>← Back</Button>
        <Button variant="primary" disabled={saving || !questionValid || selectedModels.length !== 2} loading={saving} onClick={finish}>Continue to the Arena →</Button></div>
    </section>}
  </div>;
};
