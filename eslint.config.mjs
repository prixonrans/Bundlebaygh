import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'scripts/**/*', 'api/**/*', 'netlify/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
