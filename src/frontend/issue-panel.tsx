import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Inline,
  Link,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import type { ActionError } from '../actions/run-action';
import type { CheckResponse, PublicFinding } from '../services/decisions';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'done'; result: CheckResponse };

const findingStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.150',
});

const dateFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : dateFormat.format(parsed);
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function FindingCard({ finding }: { finding: PublicFinding }) {
  const { decision, reason } = finding;
  return (
    <Box xcss={findingStyle}>
      <Stack space="space.075">
        <Text weight="bold">{decision.statement}</Text>
        <Text>{reason}</Text>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Link href={decision.sourceUrl} openNewTab>
            {decision.sourceTitle || 'Open source'}
          </Link>
          <Text color="color.text.subtlest" size="small">
            Decided {formatDate(decision.date)}
          </Text>
        </Inline>
      </Stack>
    </Box>
  );
}

function Result({ result }: { result: CheckResponse }) {
  const conflicts = result.findings.filter(({ verdict }) => verdict === 'conflict');
  const related = result.findings.filter(({ verdict }) => verdict === 'related');

  if (result.method === 'none') {
    return (
      <Text>
        No decisions are on record yet. Ask the Precedent agent to index your decision pages.
      </Text>
    );
  }

  const [first] = conflicts;
  const title =
    conflicts.length === 1 && first
      ? `Conflicts with ${first.decision.sourceTitle || 'a past decision'}`
      : `Conflicts with ${plural(conflicts.length, 'past decision')}`;

  return (
    <Stack space="space.200">
      {conflicts.length > 0 ? (
        <SectionMessage appearance="warning" title={title}>
          <Text>Read the decision before starting, or reopen it with its owner.</Text>
        </SectionMessage>
      ) : (
        <Text>No conflicts with the {plural(result.checkedAgainst, 'decision')} on record.</Text>
      )}

      {conflicts.map((finding) => (
        <FindingCard key={finding.decision.id} finding={finding} />
      ))}

      {related.length > 0 && (
        <Stack space="space.100">
          <Text weight="medium">Related decisions</Text>
          {related.map((finding) => (
            <FindingCard key={finding.decision.id} finding={finding} />
          ))}
        </Stack>
      )}

      {result.method === 'keyword' && (
        <Text color="color.text.subtlest" size="small">
          Matched by shared words only, because the model was unavailable.
        </Text>
      )}
    </Stack>
  );
}

function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const check = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const response = (await invoke('checkIssue')) as CheckResponse | ActionError;
      setState(
        'error' in response
          ? { kind: 'error', message: response.error }
          : { kind: 'done', result: response },
      );
    } catch {
      setState({ kind: 'error', message: 'Precedent could not be reached. Try again.' });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  if (state.kind === 'loading') {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Checking" />
        <Text>Checking this issue against your team&apos;s decisions</Text>
      </Inline>
    );
  }

  if (state.kind === 'error') {
    return (
      <SectionMessage appearance="error" title="This issue could not be checked">
        <Stack space="space.100" alignInline="start">
          <Text>{state.message}</Text>
          <Button onClick={() => void check()}>Try again</Button>
        </Stack>
      </SectionMessage>
    );
  }

  return (
    <Stack space="space.200">
      <Result result={state.result} />
      <Inline spread="space-between" alignBlock="center">
        <Text color="color.text.subtlest" size="small">
          Checked against {plural(state.result.checkedAgainst, 'decision')}
        </Text>
        <Button appearance="subtle" spacing="compact" onClick={() => void check()}>
          Check again
        </Button>
      </Inline>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
