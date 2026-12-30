import { RECORD_RESULT, RECORD_EDIT, CONSUME_CRATE, SPEND_TICKET } from '../actionTypes';
import { emptyMemory, recordResult, consumeCrate, logTrace } from '../../engine/director';
import { emptyProof, awardTicket } from '../../engine/pitch';

const initialState = { memory: emptyMemory(), proof: emptyProof(), crateDay: null };

const today = () => new Date().toISOString().slice(0, 10);

export default function(state = initialState, action) {
  switch (action.type) {
    case RECORD_RESULT: {
      const i = action.payload;
      let memory = recordResult(state.memory, i.conceptId, i.pass);
      memory = logTrace(memory, 'read', `${i.conceptId}: ${i.pass ? 'green' : 'red'} at level ${i.level}`);
      let proof = { ...state.proof };
      if (i.pass) {
        if (i.level >= 2 && !i.isDebug && !i.isTransfer) {
          proof.step2Pass = !i.usedReveal && !i.usedStepDown;
          proof.usedReveal = !!i.usedReveal;
          proof.usedMercyStepDown = !!i.usedStepDown;
        }
        if (i.isTransfer) proof.transferPass = true;
        if (i.isDebug) proof.debugCatch = true;
      }
      proof = awardTicket(proof, today());
      return { ...state, memory, proof };
    }
    case RECORD_EDIT:
      return {
        ...state,
        proof: { ...state.proof, editEvents: [...state.proof.editEvents, action.payload].slice(-50) }
      };
    case SPEND_TICKET:
      return { ...state, proof: { ...state.proof, ticketHeld: false } };
    case CONSUME_CRATE: {
      const day = today();
      const memory = state.crateDay === day ? state.memory : { ...state.memory, cratesToday: 0 };
      return { ...state, crateDay: day, memory: consumeCrate(memory) };
    }
    default:
      return state;
  }
}

