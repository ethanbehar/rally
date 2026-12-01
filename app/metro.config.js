// Phone-only libraries can't load in a browser. For the web build, point them at small
// stand-ins so the rest of the app runs.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);
const stub = (f) => path.resolve(__dirname, "web-stubs", f);
const webStubs = {
  "@stripe/stripe-react-native": stub("stripe.tsx"),
  "@stripe/stripe-identity-react-native": stub("stripe-identity.tsx"),
  "react-native-maps": stub("maps.tsx"),
  "@react-native-community/datetimepicker": stub("datetimepicker.tsx"),
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === "web" && webStubs[moduleName]) return { type: "sourceFile", filePath: webStubs[moduleName] };
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
