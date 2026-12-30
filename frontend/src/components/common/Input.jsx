import React, { useId } from 'react';

export const Input = ({
  label,
  error,
  helperText,
  icon,
  className = '',
  id,
  type = 'text',
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const descriptionId = `${inputId}-description`;
  const describedBy = [props['aria-describedby'], (error || helperText) && descriptionId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`form-field ${error ? 'has-error' : ''} ${className}`}>
      {label && <label htmlFor={inputId} className="form-label">{label}</label>}
      <div className="input-wrapper">
        {icon && <span className="input-icon">{icon}</span>}
        <input
          id={inputId}
          type={type}
          className={`input-control ${icon ? 'has-icon' : ''}`}
          {...props}
          aria-invalid={Boolean(error) || props['aria-invalid'] || undefined}
          aria-describedby={describedBy}
        />
      </div>
      {error && <span id={descriptionId} className="form-error">{error}</span>}
      {!error && helperText && <span id={descriptionId} className="form-helper">{helperText}</span>}
    </div>
  );
};

export const Textarea = ({
  label,
  error,
  helperText,
  className = '',
  id,
  rows = 4,
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const descriptionId = `${inputId}-description`;
  const describedBy = [props['aria-describedby'], (error || helperText) && descriptionId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`form-field ${error ? 'has-error' : ''} ${className}`}>
      {label && <label htmlFor={inputId} className="form-label">{label}</label>}
      <textarea
        id={inputId}
        rows={rows}
        className="textarea-control"
        {...props}
        aria-invalid={Boolean(error) || props['aria-invalid'] || undefined}
        aria-describedby={describedBy}
      />
      {error && <span id={descriptionId} className="form-error">{error}</span>}
      {!error && helperText && <span id={descriptionId} className="form-helper">{helperText}</span>}
    </div>
  );
};
