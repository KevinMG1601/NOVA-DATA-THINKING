import { useCallback, useMemo } from 'react';
import type { Shift } from '@/types';
import { validateStep, findBlockingValidation, type StepValidationContext } from './cashCreateHelpers';

export interface UseCashValidationOptions {
  duplicate: boolean;
  shift: Shift;
  evidence: string[];
  transferItems: Array<{ amount: string }>;
  posEvidence: string[];
}

export interface UseCashValidationReturn {
  validateStep: (index: number) => string;
  findBlockingValidation: () => string | undefined;
  context: StepValidationContext;
}

export function useCashValidation(options: UseCashValidationOptions): UseCashValidationReturn {
  const context: StepValidationContext = useMemo(() => ({
    duplicate: options.duplicate,
    shift: options.shift,
    evidence: options.evidence,
    transferItems: options.transferItems,
    posEvidence: options.posEvidence,
  }), [options.duplicate, options.shift, options.evidence, options.transferItems, options.posEvidence]);

  const validateStepFn = useCallback(
    (index: number) => validateStep(index, context),
    [context],
  );

  const findBlockingFn = useCallback(
    () => findBlockingValidation(context),
    [context],
  );

  return {
    validateStep: validateStepFn,
    findBlockingValidation: findBlockingFn,
    context,
  };
}
