import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeContextualResponse,
  composeOperationResponse,
  presentAssistantResponse
} from '../js/responseComposer.js';

test('composes concise English and Hinglish confirmations from confirmed reminder facts', () => {
  assert.equal(
    composeContextualResponse({
      type: 'create-confirmed',
      language: 'en',
      title: 'Call Rahul',
      when: 'tomorrow, 5:00 PM'
    }),
    'Reminder set: Call Rahul, tomorrow, 5:00 PM.'
  );
  assert.equal(
    composeContextualResponse({
      type: 'update-confirmed',
      language: 'hinglish',
      title: 'Call Rahul',
      change: '6:00 PM'
    }),
    'Call Rahul reminder: 6:00 PM update ho gaya.'
  );
  assert.equal(
    composeContextualResponse({ type: 'delete-confirmed', language: 'en', title: 'Dentist' }),
    'Deleted the Dentist reminder.'
  );
});

test('composes meaningful clarifications and simple errors in both supported languages', () => {
  assert.equal(
    composeContextualResponse({ type: 'clarify-target', language: 'en' }),
    'Which reminder do you mean? Please tell me its task.'
  );
  assert.equal(
    composeContextualResponse({ type: 'clarify-create', language: 'hinglish', missingFields: ['time'] }),
    'Kis date aur time par yaad dilaoon?'
  );
  assert.equal(
    composeContextualResponse({ type: 'validation-error', language: 'en', errorMessage: 'Choose a future time.' }),
    'Choose a future time.'
  );
  assert.equal(composeContextualResponse({ type: 'update-failed', language: 'en' }), 'I could not confirm that change. Please try again.');
});

test('generates contextual reminder lists and avoids repetitive empty responses', () => {
  assert.equal(
    composeContextualResponse({
      type: 'list',
      language: 'en',
      dateLabel: 'Tomorrow',
      items: [
        { title: 'Call Rahul', when: '5:00 PM' },
        { title: 'Dentist', when: '6:00 PM' }
      ]
    }),
    'Tomorrow: Call Rahul, 5:00 PM. Dentist, 6:00 PM.'
  );
  assert.equal(composeContextualResponse({ type: 'no-results', language: 'en' }), 'I could not find any matching reminders.');
});

test('ordinary AI replies cannot claim an unverified reminder operation succeeded', () => {
  assert.equal(
    composeContextualResponse({ type: 'general', language: 'en', modelReply: 'I saved your reminder.' }),
    'I’m here to help. What would you like to do?'
  );
  assert.equal(
    composeContextualResponse({ type: 'general', language: 'hinglish', modelReply: 'Reminder set ho gaya.' }),
    'Main madad ke liye yahan hoon. Aap kya karna chahenge?'
  );
  assert.equal(
    composeContextualResponse({ type: 'general', language: 'en', modelReply: 'I can help you with that.' }),
    'I can help you with that.'
  );
});

test('operation responses cannot announce success unless the application confirms it', () => {
  assert.equal(
    composeOperationResponse({ operation: 'create', confirmed: false, language: 'en', title: 'Call Rahul' }),
    'I could not confirm that the reminder was saved. Please try again.'
  );
  assert.equal(
    composeOperationResponse({ operation: 'update', confirmed: true, language: 'en', title: 'Call Rahul', change: '6:00 PM' }),
    'Updated Call Rahul: 6:00 PM.'
  );
  assert.equal(
    composeOperationResponse({ operation: 'delete', confirmed: false, language: 'en', title: 'Dentist' }),
    'I could not confirm that the reminder was deleted. Please try again.'
  );
});

test('text and voice presentation receive the same composed response', () => {
  const message = composeContextualResponse({
    type: 'update-confirmed',
    language: 'en',
    title: 'Call Rahul',
    change: '6:00 PM'
  });
  let displayed = '';
  let spoken = '';
  let speechOptions;

  const result = presentAssistantResponse(message, {
    language: 'en',
    onDisplay: (text) => {
      displayed = text;
    },
    speak: (text, options) => {
      spoken = text;
      speechOptions = options;
    }
  });

  assert.equal(result, message);
  assert.equal(displayed, message);
  assert.equal(spoken, message);
  assert.deepEqual(speechOptions, { lang: 'en' });
});
