module.exports = {
    apps: [{
        name: "mongo-to-mysql",
        script: "migrate.js",
        autorestart: false,
    }, ],
};
