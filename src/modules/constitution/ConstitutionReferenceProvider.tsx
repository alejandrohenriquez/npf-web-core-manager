import React, { createContext, useContext, useMemo } from 'react';
import { useProjectConstitutionQuery } from '../../hooks/useProjectConstitutionQuery';
import {
  ConstitutionRuleEntry,
  EMPTY_CONSTITUTION_RULE_MAP,
  buildConstitutionRuleIndex,
} from './constitutionRuleIndex';

export interface ConstitutionReferenceContextValue {
  projectKey?: string;
  hasConstitution: boolean;
  rulesByCode: ReadonlyMap<string, ConstitutionRuleEntry>;
}

const DEFAULT_CONTEXT_VALUE: ConstitutionReferenceContextValue = {
  projectKey: undefined,
  hasConstitution: false,
  rulesByCode: EMPTY_CONSTITUTION_RULE_MAP,
};

export const ConstitutionReferenceContext =
  createContext<ConstitutionReferenceContextValue>(DEFAULT_CONTEXT_VALUE);

export interface ConstitutionReferenceProviderProps {
  projectKey?: string;
  children: React.ReactNode;
}

export const ConstitutionReferenceProvider: React.FC<ConstitutionReferenceProviderProps> = ({
  projectKey,
  children,
}) => {
  const normalizedProjectKey = projectKey?.trim() || undefined;
  const constitutionQuery = useProjectConstitutionQuery(normalizedProjectKey, {
    category: 'ALL',
  });

  const hasConstitution = Boolean(
    normalizedProjectKey &&
      !constitutionQuery.isError &&
      constitutionQuery.data?.has_constitution,
  );

  const rulesByCode = useMemo(() => {
    if (!hasConstitution || !constitutionQuery.data) {
      return EMPTY_CONSTITUTION_RULE_MAP;
    }
    return buildConstitutionRuleIndex(constitutionQuery.data);
  }, [hasConstitution, constitutionQuery.data]);

  const value = useMemo<ConstitutionReferenceContextValue>(
    () => ({
      projectKey: normalizedProjectKey,
      hasConstitution,
      rulesByCode,
    }),
    [normalizedProjectKey, hasConstitution, rulesByCode],
  );

  return (
    <ConstitutionReferenceContext.Provider value={value}>
      {children}
    </ConstitutionReferenceContext.Provider>
  );
};

export function useConstitutionReferences(): ConstitutionReferenceContextValue {
  return useContext(ConstitutionReferenceContext);
}
