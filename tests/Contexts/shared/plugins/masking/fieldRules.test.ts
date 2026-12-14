import {
  classifyField,
  truncateCell
} from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';

describe('field rules', () => {
  it.each([
    'password',
    'token',
    'authorization',
    'cookie',
    'secret',
    'apikey',
    'email',
    'latitude',
    'longitude',
    'position',
    'coordinates',
    'username'
  ])('treats a name holding %s as sensitive', (word) => {
    expect(classifyField(word)).toBe('sensitive');
    expect(classifyField(`new${word}Value`)).toBe('sensitive');
  });

  it.each([
    'AUTHORIZATION',
    'Email',
    'access-token',
    'api_key',
    'set-cookie',
    'userEmail'
  ])('ignores letter case, hyphens and underscores in %s', (name) => {
    expect(classifyField(name)).toBe('sensitive');
  });

  it.each(['resumeToken', 'emailValidated'])('keeps %s', (name) => {
    expect(classifyField(name)).toBe('exception');
  });

  it('selects the truncation rule of the cell only', () => {
    expect(classifyField('client.address')).toBe('other');
    expect(classifyField('cell')).toBe('cell');
    expect(classifyField('cells')).toBe('other');
  });

  it('leaves any other name alone', () => {
    expect(classifyField('userId')).toBe('other');
    expect(classifyField('user_agent.original')).toBe('other');
  });

  it('keeps the first 5 characters of a weather cell', () => {
    expect(truncateCell('u33dc0')).toBe('u33dc');
  });
});
