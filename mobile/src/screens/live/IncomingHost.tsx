import React, {useCallback} from 'react';
import {Modal} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {useLoad} from '../../lib/useLoad';
import {PutThroughScreen} from './PutThroughScreen';

/**
 * Shows the put-through screen over the app while a put-through is ringing.
 * In the prototype this is driven by the data layer; on a real phone it will
 * be raised by the incoming call itself (native, later part).
 */
export function IncomingHost() {
  const api = useApi();
  const fetcher = useCallback(() => api.getIncoming(), [api]);
  const {state, setState} = useLoad(fetcher);
  const call = state.phase === 'ready' ? state.data : null;
  if (!call) {
    return null;
  }
  const choose = (choice: 'answer' | 'message') => {
    setState({phase: 'ready', data: null});
    api.answerIncoming(call.id, choice).catch(() => {});
  };
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => choose('message')}>
      <PutThroughScreen
        call={call}
        onAnswer={() => choose('answer')}
        onMessage={() => choose('message')}
      />
    </Modal>
  );
}
