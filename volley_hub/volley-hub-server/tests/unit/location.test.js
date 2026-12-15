const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');

const locationService = require('../../src/services/locationService');
const { stub } = require('../helpers/unit');

const geoResponse = (street, house) => ({
    data: {
        response: {
            GeoObjectCollection: {
                featureMember: [{
                    GeoObject: {
                        Point: { pos: '27.561 53.902' },
                        metaDataProperty: {
                            GeocoderMetaData: {
                                Address: {
                                    Components: [
                                        { kind: 'street', name: street },
                                        { kind: 'house', name: house },
                                        { kind: 'locality', name: 'Минск' }
                                    ]
                                }
                            }
                        }
                    }
                }]
            }
        }
    }
});

describe('AdvertMapTests', () => {
    test('возвращает координаты площадки по адресу', async (t) => {
        locationService.geocodeCache.clear();
        t.after(stub(axios, { get: async () => geoResponse('улица Ленина', '10') }));

        const coords = await locationService.getAddressCoordinates('ул. Ленина 10, Минск');
        assert.deepEqual(coords, { lat: 53.902, lon: 27.561 });
    });

    test('кеширует координаты повторного запроса', async (t) => {
        locationService.geocodeCache.clear();
        let calls = 0;
        t.after(stub(axios, {
            get: async () => {
                calls += 1;
                return geoResponse('улица Ленина', '10');
            }
        }));

        await locationService.getAddressCoordinates('ул. Ленина 10, Минск');
        await locationService.getAddressCoordinates('ул. Ленина 10, Минск');
        assert.equal(calls, 1);
    });

    test('нормализует корректный адрес Минска', async (t) => {
        t.after(stub(axios, { get: async () => geoResponse('улица Ленина', '10') }));

        const validation = await locationService.validateAddress('ул. Ленина 10');
        assert.equal(validation.isValid, true);
        assert.equal(validation.normalizedAddress, 'улица Ленина 10, Минск');
    });

    test('отклоняет адрес без улицы и дома', async (t) => {
        t.after(stub(axios, { get: async () => ({ data: { response: { GeoObjectCollection: { featureMember: [] } } } }) }));

        const validation = await locationService.validateAddress('Минск');
        assert.equal(validation.isValid, false);
        assert.match(validation.errorMessage, /Некорректный формат адреса/);
    });

    test('отклоняет пустой адрес', async () => {
        const validation = await locationService.validateAddress('   ');
        assert.equal(validation.isValid, false);
    });

    test('сортирует объявления по расстоянию до площадки', async (t) => {
        t.after(stub(locationService, {
            validateAddress: async () => ({ isValid: true, normalizedAddress: 'Минск' }),
            getAddressCoordinates: async (address) => (
                address === 'Минск' ? { lat: 53.90, lon: 27.56 } :
                    address === 'Близко' ? { lat: 53.91, lon: 27.56 } :
                        { lat: 54.20, lon: 27.56 }
            )
        }));

        const result = await locationService.getNearestAdverts(
            [{ id: 1, address: 'Далеко' }, { id: 2, address: 'Близко' }],
            'Минск'
        );

        assert.equal(result.adverts[0].advert.id, 2);
        assert.ok(result.adverts[0].distance < result.adverts[1].distance);
    });
});
