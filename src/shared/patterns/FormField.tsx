import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  helperText?: string;
  error?: string | null;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  helperText,
  error,
  optional = false,
  children,
  className = '',
}: FormFieldProps) {
  const generatedId = useId();
  const childProps = isValidElement(children)
    ? (children.props as Record<string, unknown>)
    : null;
  const fieldId =
    htmlFor ??
    (childProps && typeof childProps.id === 'string' ? childProps.id : generatedId);
  const helperId = `${fieldId}-helper`;
  const errorId = `${fieldId}-error`;

  const describedByParts: string[] = [];
  if (helperText) describedByParts.push(helperId);
  if (error) describedByParts.push(errorId);
  const describedBy = describedByParts.length > 0 ? describedByParts.join(' ') : undefined;

  let controlNode = children;
  if (isValidElement(children)) {
    const childEl = children as ReactElement<Record<string, unknown>>;
    const existingDescribedBy =
      typeof childEl.props['aria-describedby'] === 'string'
        ? childEl.props['aria-describedby']
        : undefined;
    const mergedDescribedBy = [existingDescribedBy, describedBy].filter(Boolean).join(' ') || undefined;

    controlNode = cloneElement(childEl, {
      ...(htmlFor ? {} : { id: childEl.props.id ?? fieldId }),
      'aria-describedby': mergedDescribedBy,
      'aria-invalid': error ? true : childEl.props['aria-invalid'],
    });
  }

  return (
    <div
      className={[
        'pattern-field',
        error ? 'pattern-field--invalid' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <label className="pattern-field__label" htmlFor={fieldId}>
        <span>{label}</span>
        {optional ? <span className="pattern-field__optional">(Optional)</span> : null}
      </label>
      <div className="pattern-field__control">{controlNode}</div>
      {helperText ? (
        <p id={helperId} className="pattern-field__helper">
          {helperText}
        </p>
      ) : null}
      {error ? (
        <div id={errorId} className="pattern-field__error" role="alert">
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  );
}
