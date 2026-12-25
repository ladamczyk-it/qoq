import { stripVTControlCharacters } from 'util';

import prompts from 'prompts';

interface IWizardQuestion {
  key: string;
  type: string;
  message: string;
  choices?: { value: unknown; title: string; description?: string }[];
  default: unknown;
  answer: unknown;
}

export interface IWizardSession {
  answers: Record<string, unknown>;
  /** Nothing is written: handlers only record what they would write. */
  dryRun: boolean;
  questions: IWizardQuestion[];
  writes: string[];
}

let session: IWizardSession | undefined;

export const getWizardSession = (): IWizardSession | undefined => session;

export const startWizardSession = (
  answers: Record<string, unknown>,
  dryRun: boolean
): IWizardSession => (session = { answers, dryRun, questions: [], writes: [] });

export const endWizardSession = (): void => {
  session = undefined;
};

/** Keys that answered no question: a typo, or an answer whose condition is off. */
export const findUnusedAnswers = ({ answers, questions }: IWizardSession): string[] => {
  const asked = new Set(questions.map(({ key }) => key));

  return Object.keys(answers).filter((key) => !asked.has(key));
};

const getDefault = (question: prompts.PromptObject, initial: unknown): unknown => {
  const choices = (question.choices ?? []) as prompts.Choice[];

  switch (question.type) {
    case 'select':
      return choices[typeof initial === 'number' ? initial : 0]?.value;
    case 'multiselect':
      return choices.filter(({ selected }) => selected).map(({ value }) => value as unknown);
    case 'list':
      return typeof initial === 'string' && initial
        ? initial.split((question.separator as string | undefined) ?? ',').filter(Boolean)
        : [];
    case 'toggle':
      return !!initial;
    default:
      return initial ?? '';
  }
};

// The answers file is outside input: a wrong value must stop the run, not reach the config.
const isValid = (question: prompts.PromptObject, value: unknown): boolean => {
  const values = ((question.choices ?? []) as prompts.Choice[]).map(
    (choice) => choice.value as unknown
  );
  const isStringList = Array.isArray(value) && value.every((entry) => typeof entry === 'string');

  switch (question.type) {
    case 'select':
      return values.includes(value);
    case 'multiselect':
      return isStringList && value.every((entry) => values.includes(entry));
    case 'list':
      return isStringList;
    case 'toggle':
      return typeof value === 'boolean';
    case 'number':
      return typeof value === 'number';
    default:
      return typeof value === 'string';
  }
};

/**
 * `prompts`, or the same questions answered from a session. A session is how an
 * agent, which has no TTY, runs the wizard without a second copy of its
 * questions. `scope` tells apart questions a wizard asks once per template.
 */
export const ask = async <T>(
  questions: prompts.PromptObject | prompts.PromptObject[],
  options?: prompts.Options,
  scope?: string
): Promise<T> => {
  if (!session) {
    return (await prompts(questions, options)) as T;
  }

  const result: Record<string, unknown> = {};
  let previous: unknown;

  for (const question of [questions].flat()) {
    const type =
      typeof question.type === 'function'
        ? question.type(previous, result, question)
        : question.type;

    if (!type) {
      continue;
    }

    const resolved = { ...question, type } as prompts.PromptObject;
    const name = question.name as string;
    const key = scope ? `${scope}.${name}` : name;
    const fallback = getDefault(resolved, question.initial);
    const value = key in session.answers ? session.answers[key] : fallback;

    session.questions.push({
      key,
      type: type,
      message: stripVTControlCharacters(question.message as string),
      ...(question.choices && {
        choices: (question.choices as prompts.Choice[]).map(
          ({ title, value: choiceValue, description }) => ({
            title,
            value: choiceValue as unknown,
            ...(description && { description }),
          })
        ),
      }),
      default: fallback,
      answer: value,
    });

    if (key in session.answers && !isValid(resolved, value)) {
      throw new Error(`Invalid answer for "${key}": ${JSON.stringify(value)}`);
    }

    result[name] = value;
    previous = value;
  }

  return result as T;
};
