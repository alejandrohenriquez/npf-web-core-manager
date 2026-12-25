import React from 'react';
import { Link } from 'react-router-dom';
import { useConstitutionReferences } from '../constitution/ConstitutionReferenceProvider';
import { ConstitutionRuleEntry } from '../constitution/constitutionRuleIndex';
import { ConstitutionRuleTooltip } from '../constitution/ConstitutionRuleTooltip';
import { tokenizeNpfReferences } from './referenceEnricher';

export interface InlineReferenceTextProps {
  text: string;
  projectKey?: string;
  rulesByCode?: ReadonlyMap<string, ConstitutionRuleEntry>;
  className?: string;
}

export const InlineReferenceText: React.FC<InlineReferenceTextProps> = ({
  text,
  projectKey: propProjectKey,
  rulesByCode: propRulesByCode,
  className,
}) => {
  const context = useConstitutionReferences();
  const effectiveProjectKey = propProjectKey?.trim() || context.projectKey;
  const effectiveRules = propRulesByCode ?? context.rulesByCode;

  if (!text) return null;

  const tokens = tokenizeNpfReferences(text, {
    projectKey: effectiveProjectKey,
    rulesByCode: effectiveRules,
  });

  if (tokens.length === 1 && tokens[0].kind === 'text') {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const content = tokens.map((token, idx) => {
    if (token.kind === 'text') {
      return <React.Fragment key={idx}>{token.value}</React.Fragment>;
    }
    if (token.kind === 'rule') {
      return (
        <ConstitutionRuleTooltip
          key={idx}
          code={token.code}
          label={token.value}
          projectKey={effectiveProjectKey}
          rulesByCode={effectiveRules}
        />
      );
    }
    return (
      <Link
        key={idx}
        to={token.href}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation();
          }
        }}
        className="text-indigo-600 underline underline-offset-2 hover:text-indigo-800"
      >
        {token.value}
      </Link>
    );
  });

  return className ? <span className={className}>{content}</span> : <>{content}</>;
};
