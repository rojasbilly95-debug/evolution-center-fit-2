import unittest

from pydantic import ValidationError

from main import (
    Ejercicio,
    PerfilCliente,
    Rutina,
    SolicitudRecomendacion,
    evaluar_recomendaciones,
    evaluar_rutina,
)


class PruebasObjetivosAdaptables(unittest.TestCase):
    def perfil(self, **cambios):
        datos = dict(
            objetivo="perder_grasa",
            experiencia="principiante",
            frecuencia_semanal=4,
            minutos_por_sesion=60,
            lugar="gimnasio",
            equipamiento_gimnasio=["mancuernas"],
            disponibilidad_semanal=[
                dict(dia=dia, lugar="gimnasio", modalidad="virtual")
                for dia in (1, 2, 4, 6)
            ],
        )
        datos.update(cambios)
        return PerfilCliente(**datos)

    def rutina(self, **cambios):
        datos = dict(
            id=1,
            nombre="Rutina de prueba",
            objetivo="mejorar_condicion_fisica",
            nivel="principiante",
            frecuencia_semanal=4,
            duracion_min=50,
            lugar="gimnasio",
            estado="publicada",
            ejercicios=[Ejercicio(
                nombre="Sentadilla con mancuernas",
                nivel="principiante",
                lugar="gimnasio",
                equipamiento="mancuernas",
            )],
        )
        datos.update(cambios)
        return Rutina(**datos)

    def test_condicion_fisica_complementa_grasa_sin_ser_elegible(self):
        resultado = evaluar_rutina(self.perfil(), self.rutina())
        self.assertFalse(resultado["elegible"])
        self.assertEqual(resultado["estado_compatibilidad"], "adaptable")
        self.assertEqual(resultado["desglose_puntaje"]["objetivo"], 12)
        self.assertEqual(len(resultado["ajustes_requeridos"]), 1)

    def test_objetivo_secundario_prioriza_sin_sustituir_principal(self):
        perfil = self.perfil(objetivo_secundario="ganar_masa_muscular")
        resultado = evaluar_rutina(
            perfil, self.rutina(objetivo="ganar_masa_muscular")
        )
        self.assertFalse(resultado["elegible"])
        self.assertEqual(resultado["estado_compatibilidad"], "adaptable")
        self.assertEqual(resultado["desglose_puntaje"]["objetivo"], 20)

    def test_objetivo_no_relacionado_no_se_adapta_sin_meta_secundaria(self):
        resultado = evaluar_rutina(
            self.perfil(), self.rutina(objetivo="ganar_masa_muscular")
        )
        self.assertEqual(resultado["estado_compatibilidad"], "no_compatible")

    def test_rutina_de_tres_dias_requiere_ajustar_cuarto_dia(self):
        resultado = evaluar_rutina(
            self.perfil(), self.rutina(frecuencia_semanal=3)
        )
        self.assertFalse(resultado["elegible"])
        self.assertEqual(resultado["estado_compatibilidad"], "adaptable")
        self.assertEqual(len(resultado["ajustes_requeridos"]), 2)

    def test_objetivo_correcto_con_menos_dias_tambien_adaptable(self):
        resultado = evaluar_rutina(
            self.perfil(),
            self.rutina(objetivo="perder_grasa", frecuencia_semanal=3),
        )
        self.assertFalse(resultado["elegible"])
        self.assertEqual(resultado["estado_compatibilidad"], "adaptable")
        self.assertEqual(len(resultado["ajustes_requeridos"]), 1)

    def test_falta_equipo_impide_adaptacion(self):
        resultado = evaluar_rutina(
            self.perfil(equipamiento_gimnasio=[]), self.rutina()
        )
        self.assertEqual(resultado["estado_compatibilidad"], "no_compatible")

    def test_mas_dias_de_los_disponibles_no_se_adapta(self):
        resultado = evaluar_rutina(
            self.perfil(), self.rutina(frecuencia_semanal=5)
        )
        self.assertEqual(resultado["estado_compatibilidad"], "no_compatible")

    def test_borrador_nunca_es_adaptable(self):
        resultado = evaluar_rutina(
            self.perfil(), self.rutina(estado="borrador")
        )
        self.assertEqual(resultado["estado_compatibilidad"], "no_compatible")

    def test_objetivo_secundario_repetido_es_invalido(self):
        with self.assertRaises(ValidationError):
            self.perfil(objetivo_secundario="perder_grasa")

    def test_resultados_se_ordenan_elegible_adaptable_no_compatible(self):
        rutinas = [
            self.rutina(id=1, objetivo="ganar_masa_muscular"),
            self.rutina(id=2),
            self.rutina(id=3, objetivo="perder_grasa"),
        ]
        respuesta = evaluar_recomendaciones(SolicitudRecomendacion(
            perfil=self.perfil(), rutinas=rutinas
        ))
        self.assertEqual(respuesta["total_elegibles"], 1)
        self.assertEqual(respuesta["total_adaptables"], 1)
        self.assertIn("adaptaciones_v1", respuesta["metodo"])
        self.assertEqual(
            [item["rutina_id"] for item in respuesta["resultados"]],
            [3, 2, 1],
        )


if __name__ == "__main__":
    unittest.main()
