const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The Anthropic SDK's ESM build has an import cycle (beta/messages <-> lib/tools/BetaToolRunner) that
// Metro evaluates in the wrong order on native ("Cannot read property 'BetaToolRunner' of undefined").
// Its CommonJS build handles the cycle lazily, so resolve the SDK with the "require" condition.
const upstreamResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = upstreamResolve ?? context.resolveRequest;
  if (moduleName === '@anthropic-ai/sdk' || moduleName.startsWith('@anthropic-ai/sdk/')) {
    return resolve({ ...context, unstable_conditionNames: ['require', 'default'] }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
