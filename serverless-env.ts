// Ensures Express app wrappers for serverless runtimes never bind a TCP port via app.listen()
process.env.BUNDLEBAY_SERVERLESS = '1';
