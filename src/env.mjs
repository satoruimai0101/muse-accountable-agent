// Must be imported first: grpc-js reads the proxy env when clients are created.
process.env.grpc_proxy = process.env.grpc_proxy || process.env.https_proxy || process.env.HTTPS_PROXY || '';
