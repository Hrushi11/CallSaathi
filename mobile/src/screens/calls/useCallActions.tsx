import React, {useCallback, useState} from 'react';
import {Linking} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {CallSummary, Outcome, RuleReceipt} from '../../api/types';
import {useUndoBar} from '../../components/UndoBar';
import {CardAction} from '../../lib/calls';
import {strings} from '../../strings';
import {CorrectionSheet, GenuineSheet, ReportSheet} from './CallSheets';

/** Where a Sanchar Saathi report is filed. The hand-off is manual for now. */
export const SANCHAR_SAATHI_URL = 'https://sancharsaathi.gov.in';

/**
 * The actions a call offers, shared by the list and the detail screen.
 * Anything that creates a rule confirms in the UndoBar with a way back.
 * Render `sheets` once in the screen that uses this.
 */
export function useCallActions() {
  const api = useApi();
  const notify = useUndoBar();
  const [correcting, setCorrecting] = useState<CallSummary | null>(null);
  const [clearing, setClearing] = useState<CallSummary | null>(null);
  const [reporting, setReporting] = useState<CallSummary | null>(null);

  const ruleMade = useCallback(
    (work: Promise<RuleReceipt>) => {
      work
        .then(({ruleId, sentence}) =>
          notify({
            text: sentence,
            onUndo: () => {
              api.undoRule(ruleId).catch(() => {});
            },
          }),
        )
        .catch(() => notify({text: strings.actionFailed}));
    },
    [api, notify],
  );

  const perform = useCallback(
    (action: CardAction, call: CallSummary) => {
      switch (action) {
        case 'call_back':
          if (call.callerNumber) {
            Linking.openURL(`tel:${call.callerNumber}`).catch(() =>
              notify({text: strings.actionFailed}),
            );
          }
          break;
        case 'put_through_next':
          ruleMade(api.submitCorrection(call.id, 'put_through'));
          break;
        case 'block':
          ruleMade(api.blockCaller(call.id));
          break;
        case 'report':
          setReporting(call);
          break;
        case 'genuine':
          setClearing(call);
          break;
      }
    },
    [api, notify, ruleMade],
  );

  const sheets = (
    <>
      <CorrectionSheet
        call={correcting}
        onClose={() => setCorrecting(null)}
        onSave={(call: CallSummary, outcome: Outcome) => {
          setCorrecting(null);
          ruleMade(api.submitCorrection(call.id, outcome));
        }}
      />
      <GenuineSheet
        call={clearing}
        onClose={() => setClearing(null)}
        onConfirm={call => {
          setClearing(null);
          ruleMade(api.markGenuine(call.id));
        }}
      />
      <ReportSheet
        call={reporting}
        onClose={() => setReporting(null)}
        onConfirm={() => {
          setReporting(null);
          Linking.openURL(SANCHAR_SAATHI_URL).catch(() =>
            notify({text: strings.actionFailed}),
          );
        }}
      />
    </>
  );

  return {perform, correct: setCorrecting, sheets};
}
