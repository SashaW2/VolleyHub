const bcrypt = require('bcryptjs');

class FakeUser {
    constructor(data) {
        Object.assign(this, data);
    }

    toJSON() {
        const { password, ...rest } = this;
        return { ...rest };
    }

    async comparePassword(password) {
        return bcrypt.compare(password, this.password);
    }

    isAdmin() {
        return this.roleId === 2;
    }

    async update(data) {
        Object.assign(this, data);
        return this;
    }
}

function makeAdvert(data) {
    const advert = {
        id: data.id,
        ...data,
        dataValues: { ...data }
    };
    advert.toJSON = () => ({ ...advert.dataValues });
    return advert;
}

function makeRes() {
    const res = {
        statusCode: 200,
        body: null
    };
    res.status = (code) => {
        res.statusCode = code;
        return res;
    };
    res.json = (body) => {
        res.body = body;
        return res;
    };
    return res;
}

function stub(target, replacements) {
    const originals = {};
    for (const [key, value] of Object.entries(replacements)) {
        originals[key] = target[key];
        target[key] = value;
    }
    return () => {
        for (const [key, value] of Object.entries(originals)) {
            target[key] = value;
        }
    };
}

module.exports = { FakeUser, makeAdvert, makeRes, stub };
