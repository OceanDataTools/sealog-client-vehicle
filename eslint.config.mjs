import js from '@eslint/js'
import { fixupConfigRules, fixupPluginRules } from '@eslint/compat'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactRedux from 'eslint-plugin-react-redux'
import prettierRecommended from 'eslint-plugin-prettier/recommended'

export default [
  {
    ignores: ['**/dist/', '**/docs/', '**/reducers/', 'webpack.config.js', 'src/client_settings.js']
  },
  {
    settings: {
      // Not 'detect': eslint-plugin-react's detection calls context.getFilename(),
      // which ESLint 10 removed. Update this when React is upgraded.
      react: { version: '17.0.2' }
    }
  },
  {
    // Lint the .dist templates (client_settings.js.dist, webpack.config.js.dist...) too
    files: ['**/*.js', '**/*.js.dist']
  },
  js.configs.recommended,
  // eslint-plugin-react and eslint-plugin-react-redux don't support ESLint 10
  // yet: fixupConfigRules / fixupPluginRules restore the context methods
  // they call (getFilename, getSourceCode...). See "overrides" in package.json.
  ...fixupConfigRules(react.configs.flat.recommended),
  {
    // eslint-plugin-react-redux has no flat config: use its recommended rules
    plugins: { 'react-redux': fixupPluginRules(reactRedux) },
    rules: reactRedux.configs.recommended.rules
  },
  prettierRecommended,
  {
    files: ['**/*.js', '**/*.js.dist'],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true }
      },
      globals: {
        ...globals.node,
        ...globals.browser,
        ...globals.jest,
        ...globals.es2021
      }
    },
    linterOptions: {
      // ESLint 8 didn't report unused eslint-disable comments by default
      reportUnusedDisableDirectives: 'off'
    },
    rules: {
      'react/jsx-no-target-blank': 0,
      'react/jsx-filename-extension': [1, { extensions: ['.js', '.jsx'] }],
      'react/prop-types': 1,
      'react-redux/connect-prefer-named-arguments': 2,
      'react-redux/prefer-separate-component-file': 0,
      quotes: 0,
      'no-console': ['error', { allow: ['warn', 'error', 'debug'] }],
      'no-trailing-spaces': 1,
      'eol-last': 1,
      'no-unused-vars': [
        1,
        {
          vars: 'all',
          args: 'after-used',
          argsIgnorePattern: 'options',
          // ESLint 8's default; ESLint 9 checks catch (err) too
          caughtErrors: 'none'
        }
      ],
      'prettier/prettier': ['error', {}, { usePrettierrc: true }]
    }
  }
]
