import {
  cloneElement,
  isValidElement,
  useId,
  type ReactElement,
  type ReactNode,
} from 'react';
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
    (childProps && typeof childProps.id === 'string'
      ? childProps.id
      : generatedId);
  const helperId = `${fieldId}-helper`;
  const errorId = `${fieldId}-error`;

  const describedByParts: string[] = [];
  if (helperText) describedByParts.push(helperId);
  if (error) describedByParts.push(errorId);
  const describedBy =
    describedByParts.length > 0 ? describedByParts.join(' ') : undefined;

  let controlNode = children;
  if (isValidElement(children)) {
    const childEl = children as ReactElement<Record<string, unknown>>;
    const existingDescribedBy =
      typeof childEl.props['aria-describedby'] === 'string'
        ? childEl.props['aria-describedby']
        : undefined;
    const mergedDescribedBy =
      [existingDescribedBy, describedBy].filter(Boolean).join(' ') || undefined;

    controlNode = cloneElement(childEl, {
      ...(htmlFor ? {} : { id: childEl.props.id ?? fieldId }),
      'aria-describedby': mergedDescribedBy,
      'aria-invalid': error ? true : childEl.props['aria-invalid'],
    });
  }

  return (
    <div className={['flex flex-col gap-1.5', className].filter(Boolean).join(' ')}>
      <label
        className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
        htmlFor={fieldId}
      >
        <span>{label}</span>
        {optional ? (
          <span className="font-normal text-slate-400">(Optional)</span>
        ) : null}
      </label>
      <div>{controlNode}</div>
      {helperText ? (
        <p id={helperId} className="text-xs leading-relaxed text-slate-400">
          {helperText}
        </p>
      ) : null}
      {error ? (
        <div
          id={errorId}
          className="flex items-start gap-1.5 rounded-lg border border-red-500/35 bg-red-500/15 px-2.5 py-2 text-xs font-medium text-red-200"
          role="alert"
        >
          <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  );
}
