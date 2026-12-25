import { describe, expect, it } from 'vitest';
import { detectMermaidBlock } from '../mermaidDetection';

describe('detectMermaidBlock', () => {
  it('detects tagged mermaid and mmd variants case-insensitively and with info-string attributes', () => {
    expect(detectMermaidBlock('language-mermaid', '', 'flowchart LR\n  A --> B')).toEqual({
      isMermaid: true,
      directive: 'flowchart',
    });
    expect(detectMermaidBlock('language-mmd', '', 'graph TD\n  A --> B')).toEqual({
      isMermaid: true,
      directive: 'graph',
    });
    expect(detectMermaidBlock('language-MERMAID', '', 'sequenceDiagram\n  A->>B: Hi')).toEqual({
      isMermaid: true,
      directive: 'sequenceDiagram',
    });
    expect(
      detectMermaidBlock('language-mermaid', 'title="Flujo principal"', 'erDiagram\n  A ||--o{ B : has'),
    ).toEqual({
      isMermaid: true,
      directive: 'erDiagram',
    });
    expect(
      detectMermaidBlock('language-mermaid{theme=base}', '', 'mindmap\n  root((NPF))'),
    ).toEqual({
      isMermaid: true,
      directive: 'mindmap',
    });
    expect(detectMermaidBlock('language-mermaid,custom', '', 'timeline\n  2026 : Launch')).toEqual({
      isMermaid: true,
      directive: 'timeline',
    });
    expect(detectMermaidBlock('language-mermaid:alt', '', 'unknown syntax')).toEqual({
      isMermaid: true,
      directive: null,
    });
  });

  it('detects all 13 untagged Mermaid directives including leading BOM and comments', () => {
    const cases: Array<{ source: string; directive: string }> = [
      { source: 'flowchart LR\n  A --> B', directive: 'flowchart' },
      { source: 'graph TB\n  A --> B', directive: 'graph' },
      { source: 'graph TD\n  A --> B', directive: 'graph' },
      { source: 'graph BT\n  A --> B', directive: 'graph' },
      { source: 'graph RL\n  A --> B', directive: 'graph' },
      { source: 'graph LR\n  A --> B', directive: 'graph' },
      { source: 'sequenceDiagram\n  Alice->>Bob: Hello', directive: 'sequenceDiagram' },
      { source: 'classDiagram\n  class A', directive: 'classDiagram' },
      { source: 'classDiagram-v2\n  class B', directive: 'classDiagram' },
      { source: 'stateDiagram\n  [*] --> Ready', directive: 'stateDiagram' },
      { source: 'stateDiagram-v2\n  [*] --> Applying', directive: 'stateDiagram' },
      { source: 'erDiagram\n  STORY ||--o{ CHANGE : owns', directive: 'erDiagram' },
      { source: 'gantt\n  title Plan', directive: 'gantt' },
      { source: 'pie\n  "Done" : 10', directive: 'pie' },
      { source: 'pie showData\n  "Done" : 10', directive: 'pie' },
      { source: 'pie title Distribución\n  "Done" : 10', directive: 'pie' },
      { source: 'gitGraph\n  commit', directive: 'gitGraph' },
      { source: 'mindmap\n  root((NPF))', directive: 'mindmap' },
      { source: 'timeline\n  title Releases', directive: 'timeline' },
      { source: 'xychart-beta\n  title "Velocity"', directive: 'xychart-beta' },
      { source: "%%{init: {'theme': 'base'}}%%\nflowchart LR\n  A --> B", directive: 'init' },
    ];

    for (const item of cases) {
      expect(detectMermaidBlock('', '', item.source)).toEqual({
        isMermaid: true,
        directive: item.directive,
      });
    }

    expect(
      detectMermaidBlock('', '', '\uFEFF\n%% comentario inicial\n  %% otro comentario\nflowchart TD\n  A --> B'),
    ).toEqual({
      isMermaid: true,
      directive: 'flowchart',
    });
  });

  it('rejects false positives in generic code and non-mermaid languages', () => {
    expect(detectMermaidBlock('', '', 'graph = new Map()')).toEqual({
      isMermaid: false,
      directive: null,
    });
    expect(detectMermaidBlock('', '', 'graph.addNode("a")')).toEqual({
      isMermaid: false,
      directive: null,
    });
    expect(detectMermaidBlock('', '', 'pie = 3.14')).toEqual({
      isMermaid: false,
      directive: null,
    });
    expect(detectMermaidBlock('language-ts', '', 'flowchart LR\n  A --> B')).toEqual({
      isMermaid: false,
      directive: null,
    });
    expect(detectMermaidBlock('language-mermaid-notes', '', 'flowchart LR\n  A --> B')).toEqual({
      isMermaid: false,
      directive: null,
    });
    expect(detectMermaidBlock('', '', '   \n\t  ')).toEqual({
      isMermaid: false,
      directive: null,
    });
    expect(detectMermaidBlock('', '', '%% solo comentario\n%% nada mas')).toEqual({
      isMermaid: false,
      directive: null,
    });
  });
});
